# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Ipsum the IPsec pangolin. Steel-blue scales rolled into a ring around one
nested, empty sample case. No lock, badge or letter: he explains, he guards nothing."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='ipsum-the-ipsec-pangolin'
start(slug,3.7,(0,0,1.3))
root=subject(slug,'Unroll from the sample case',{'W17':['sample','true']},
             'When the passage report says a private crossing needs confidentiality, unroll, look up and open the case. '
             'It is empty and its walls take up room. Gregory’s letter was never inside it and stays readable.')
steel=col('Steel-blue scale','5b94c2',.1,.12)
blue=col('Deep scale','3a6f9f',.1,.1)
pale=col('Pale scale','9accea',.08,.12)
rim=col('Scale rim','b4d8ea',.1,.06)
rivet=col('Rivet','ffd27a',.5,.15)
skin=col('Grey skin','b4bfce',glow=.1)
blush=col('Soft belly','e6cfc6')
rose=col('Nose','d98a86')
claw=col('Claw','f6e7c8',glow=.1)
case=col('Sample case','b06a2c',.35)
brass=col('Case rim','f0b650',.5,.12)
inner=col('Inner case','2b8a80',.1,.04)
lining=col('Inner lining','f7e3ae',glow=.22)
dark=col('Hollow','12202b')
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Copper iris','c4702a',.2,.18)
ink=col('Lacquer','12151d',.1)
spark=col('Glint','fffbe9',glow=1.2)

C=V((.03,.05,1.17))
R=.71
def ring(deg,r=R): return C+V((r*cos(radians(deg)),0,r*sin(radians(deg))))

def scale(p,back,out,size,mat):
    """One overlapping leaf with a pale rim and a rivet. It points toward the tail."""
    back,out=V(back).normalized(),V(out).normalized()
    side=back.cross(out).normalized()
    w,l=size
    shape=[(-.1,-.62),(.32,-.95),(.72,-.72),(1,0),(.72,.72),(.32,.95),(-.1,.62)]
    def at(a,b,h): return p+back*(l*a)+side*(w*b)+out*h
    top=[at(a,b,.05*(1-b*b)+.055*a) for a,b in shape]
    low=[at(a,b,-.02+.03*a) for a,b in shape]
    c=[at(.42,0,.115)]
    k=len(shape)
    mesh('Armour scale',top+low+c,[(i,i+1,2*k) for i in range(k-1)]+[(k-1,0,2*k)]+[(i+1,i,k+i,k+i+1) for i in range(k-1)]+[tuple(range(2*k-1,k-1,-1))],mat)
    sweep('Scale rim',[at(a*1.01,b*1.01,.055*(1-b*b)+.06*a) for a,b in shape[1:6]],.014,rim,5)

def plates(frames,rows,mats,skip=()):
    """Frames are (point, toward the tail, out, tube radius)."""
    for i,(p,back,out,r) in enumerate(frames):
        for j,a in enumerate(rows):
            a=a+(.22 if i%2 else 0)
            n=out*cos(a)-Y*sin(a)
            if (i,j) in skip: continue
            scale(p+n*r*.97,back,n,(r*.52,r*.86),mats[(i+2*j)%len(mats)])

# Haunch and feet carry him, so the ring can open.
ball('Shoulder',(-.56,.06,1.08),(.27,.29,.34),skin,18)
for s,y in ((-1,-.2),(1,.2)):
    ball('Haunch',(.42,.05+y*.9,.42),(.36,.24,.36),blue,18)
    ball('Hind foot',(.3,y-.12,.1),(.27,.16,.1),skin,14)
    ball('Fore foot',(-.34,y-.12,.1),(.22,.14,.1),skin,14)
    cord('Foreleg',[(-.6,y*.7,.98),(-.62,y-.08,.5),(-.4,y-.1,.14)],(.17,.15,.1),skin,10,10)
    for j in range(3):
        cord('Hind claw',[(.12-.0*j,y-.22+.075*j,.11),(.02,y-.25+.075*j,.1),(-.05,y-.25+.075*j,.035)],(.035,.034,.008),claw,6,6)
        cord('Fore claw',[(-.5,y-.22+.075*j,.11),(-.6,y-.25+.075*j,.1),(-.66,y-.25+.075*j,.035)],(.035,.034,.008),claw,6,6)

for i,(dx,dz) in enumerate([(-.16,.2),(.06,.26),(.26,.16),(-.2,-.02),(.02,.04),(.24,-.06)]):
    n=V((dx*.9,-.25,dz*.9))
    scale(V((.42,-.13,.42))+V((dx,-.24+.35*(dx*dx+dz*dz)/.13*.3,dz)),(.35,0,-1),n,(.13,.21),[pale,steel,blue][i%3])
# The arched back runs from the neck over the top to the root of the tail.
degs=[172-i*13.5 for i in range(16)]
tube=[.26+.115*sin(pi*(i+.6)/16.5) for i in range(16)]
sweep('Arched back',[ring(d) for d in degs],tube,blue,18)
sweep('Soft inside',[ring(d,R-.13)-Y*.05 for d in degs],[r*.86 for r in tube],blush,14)
frames=[]
for i,d in enumerate(degs[:-1]):
    a=radians(d)
    frames.append((ring(d),(sin(a),0,-cos(a)),V((cos(a),0,sin(a))),tube[i]))
plates(frames,[-.62,.0,.62,1.2],[steel,blue,pale,steel])
for i in range(1,15,2):
    a=radians(degs[i])
    p=frames[i][0]+(V((cos(a),0,sin(a)))*cos(1.02)-Y*sin(1.02))*(tube[i]+.075)
    ball('Rivet',p,.026,rivet,7)

# Two walls with a gap between them. The room taken is the lesson.
o=C+V((.0,-.12,-.02))
def shell(name,y,w,h,t,d,mat):
    for s in sides:
        block(name,o+V((s*(w-t)/2,y,0)),(t,d,h),mat,.012)
        block(name,o+V((0,y,s*(h-t)/2)),(w-2*t+.01,d,t),mat,.012)
shell('Case wall',0,.8,.62,.07,.42,case)
block('Case back',o+Y*.17,(.7,.05,.52),dark)
shell('Inner wall',-.02,.5,.34,.045,.34,inner)
block('Inner lining',o+Y*.12,(.42,.04,.26),lining)
for s in sides:
    for t in sides:
        ball('Case corner',o+V((s*.37,-.2,t*.28)),(.06,.05,.06),brass,9)
        line('Spacer',o+V((s*.33,-.05,t*.1)),o+V((s*.24,-.05,t*.1)),.018,brass,6)
lid=joint('case_front',tuple(o+V((0,-.235,.3))))
action(lid,(7,zero),(14,(-128,0,0)),(19,(-118,0,0)))
block('Case front',o+V((0,-.245,.0)),(.74,.045,.56),case,.02)
block('Front panel',o+V((0,-.275,.0)),(.56,.03,.38),inner,.015)
for s in sides:
    line('Front strap',o+V((s*.3,-.285,-.26)),o+V((s*.3,-.285,.26)),.028,brass,8)
barrel('Plain knob',o+V((0,-.31,-.17)),.05,.05,brass,Y,12)

# Tail: the lower half of the ring. It swings open across the floor.
T=ring(-40)
tail=joint('tail',tuple(T))
arcs=[-34-i*8.2 for i in range(13)]
def curl(d): return ring(d,R+.02)-Y*(.0+.12*(-34-d)/98)
rt=[.315-.0165*i for i in range(13)]
action(tail,(5,(0,0,-6)),(14,(0,38,162)),(19,(0,32,152)))
sweep('Tail',[curl(d) for d in arcs],rt,blue,16)
tf=[]
for i,d in enumerate(arcs[:-1]):
    a=radians(d)
    tf.append((curl(d),(sin(a),0,-cos(a)),V((cos(a),0,sin(a))),rt[i]))
plates(tf,[-1.9,-1.27,-.62,.0,.62,1.27,1.9,2.5,-2.5],[pale,steel,blue,steel])
a=radians(arcs[-1])
plume('Tail tip',[curl(arcs[-1]),curl(arcs[-1]-7),curl(arcs[-1]-15)],[.1,.1,.01],.6,pale,7,8)

# Head tucked toward the case. Rolling up and out turns it the right way up.
N=ring(163)
neck=joint('neck',tuple(N))
action(neck,(4,(0,-5,0)),(13,(0,158,0)),(16,(0,144,0)),(19,(0,149,0)))
path=[N,ring(182,.77)-Y*.05,ring(204,.76)-Y*.12]
cord('Neck',path,(.27,.27,.25),skin,10,16)
q=ring(208,.77)-Y*.16
fwd=V((.72,-.0,-.69)).normalized()
top=V((-.69,0,-.72)).normalized()
def at(f,u,y=0): return q+fwd*f+top*u+Y*y
import mathutils
ang=mathutils.Quaternion((0,1,0),radians(44))
ball('Skull',at(0,.0),(.32,.29,.27),skin,22,ang)
cord('Long snout',[at(.12,-.03),at(.36,-.05,-.02),at(.54,-.11,-.03)],(.23,.16,.075),skin,12,16)
ball('Nose tip',at(.555,-.115,-.03),(.075,.07,.065),rose,12)
cord('Gentle mouth',[at(.49,-.165,-.09),at(.38,-.15,-.15),at(.24,-.12,-.2)],(.006,.011,.005),ink,8,5)
for y,r in ((-.235,.135),(.2,.11)):
    p=at(.13,.06,y)
    ball('Eye ring',p-Y*(y*.2),(r*1.24,r*.7,r*1.24),blush,14)
    ball('Porcelain',p,(r,r*.72,r),pearl,18)
    k=1 if y>0 else -1
    ball('Iris',p+Y*(k*r*.42)+fwd*.012,(r*.8,r*.4,r*.8),iris,18)
    ball('Pupil',p+Y*(k*r*.63)+fwd*.018,(r*.55,r*.28,r*.55),ink,16)
    ball('Window',p+Y*(k*r*.86)+top*r*.3+fwd*r*.2,(r*.2,r*.1,r*.2),spark,8)
ball('Small ear',at(-.16,-.02,-.27),(.07,.04,.09),blush,10,ang)
for i in range(4):
    for j,yy in enumerate((-.17,0,.17)):
        p=at(.12-.15*i,.235-.03*abs(yy)*6-.012*i,yy)
        scale(p,-fwd,top+Y*yy*2.2,(.115,.2),[steel,pale,blue][(i+j)%3])
save()
