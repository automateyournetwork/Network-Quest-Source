# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Montgomery the MPLS platypus. Chocolate, mid-stride, with a peaked cap, a
bill like a ticket punch and a tail of seven broad, blank tickets."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='montgomery-the-mpls-platypus'
start(slug,3.9,(0,0,1.65))
root=subject(slug,'Fan the blank tickets',{'W18':['arrived','true']},
             'When the platform shows that a trunk has reached a village, fan the tail wide, raise the cap hand and open the bill. '
             'The tickets are blank. A trunk can arrive in a failed trial too, so this never marks an answer.')
fur=col('Chocolate fur','7a4a30')
deep=col('Dark fur','4c2a1f')
tan=col('Warm fur','a56d47')
bill=col('Bill','f0a83e',glow=.05)
under=col('Lower bill','c9762a')
steel=col('Punch steel','cfdbe0',.45,.1)
hole=col('Punch hole','2b1712')
navy=col('Conductor navy','2c4a78')
night=col('Coat shadow','182a4b')
cream=col('Shirt front','fff2d6',glow=.05)
plum=col('Mulberry waistcoat','8e2f4e')
crimson=col('Cap band','c93b45')
gold=col('Gilt','ffca57',.55,.12)
brass=col('Brass','c97b2e',.5)
foot=col('Webbed foot','ee8540')
web=col('Web','c85d2c')
ticket=col('Ticket cream','f2d79c',glow=.4)
rose=col('Ticket coral','d9634a',glow=.4)
edge=col('Ticket edge','a5482f')
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Hazel iris','a8672a',.2,.18)
ink=col('Lacquer','15131b',.1)
spark=col('Glint','fffbe9',glow=1.2)
cane=col('Baton','7b2f36')

# Mid-stride toward the claw: one foot forward and flat, one pushing off.
def paddle(p,turn,lift):
    p=V(p)
    from mathutils import Matrix
    spin=Matrix.Rotation(radians(turn),3,'Z')@Matrix.Rotation(radians(lift),3,'X')
    toes=[(-.27,-.38),(-.17,-.31),(-.07,-.46),(.07,-.46),(.17,-.31),(.27,-.38)]
    out=[(.12,.2),(-.12,.2)]+toes
    n=len(out)
    vs=[p+spin@V((x,y,h)) for h in (.0,.1) for x,y in out]
    mesh('Webbed foot',vs,[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],web,bevel=.015)
    for x,y in ((-.25,-.38),(0,-.5),(.25,-.38)):
        cord('Toe',[p+spin@V((0,.1,.1)),p+spin@V((x*.6,y*.5,.12)),p+spin@V((x,y,.06))],(.075,.065,.045),foot,8,8)
        ball('Toe nail',p+spin@V((x,y-.03,.06)),(.035,.05,.035),hole,7)
paddle((.52,-.35,.0),24,0)
paddle((-.46,.22,.03),18,0)
cord('Leading leg',[(.26,-.02,.78),(.52,-.2,.5),(.52,-.25,.1)],(.3,.22,.12),fur,12,14)
cord('Trailing leg',[(-.2,.08,.78),(-.4,.22,.45),(-.46,.2,.12)],(.3,.22,.12),deep,12,14)

# Ticket tail. It hangs folded at his heel, then opens around him.
PV=V((-.06,.44,1.5))
N=7
rest=214
def leaf(i):
    j=joint('ticket_'+str(i+1),tuple(PV+Y*(.026*i)))
    a=radians(rest-1.6*i)
    d,s=V((cos(a),0,sin(a))),V((-sin(a),0,cos(a)))
    def at(l,w,y=0): return PV+Y*(.026*i+y)+d*l+s*w
    L=1.62
    out=[(.12,-.055),(.7,-.17),(1.2,-.27),(L-.05,-.3),(L,-.2),(L-.07,-.1),(L,0),(L-.07,.1),(L,.2),(L-.05,.3),(1.2,.27),(.7,.17),(.12,.055)]
    n=len(out)
    pts=[at(l,w,-.012) for l,w in out]+[at(l,w,.012) for l,w in out]
    f=[tuple(range(n)),tuple(reversed(range(n,2*n)))]+[((k+1)%n,k,n+k,n+(k+1)%n) for k in range(n)]
    mesh('Blank ticket',pts,f,rose if i%2 else ticket)
    sweep('Ticket edge',[at(l,w,-.014) for l,w in out],.013,edge,5,True)
    cord('Ticket rib',[at(.2,0,-.02),at(.75,0,-.026),at(1.24,0,-.02)],(.02,.026,.012),brass,8,6)
    barrel('Punched eyelet',at(1.42,0,-.012),.062,.03,gold,Y,14)
    barrel('Eyelet hole',at(1.42,0,-.022),.036,.03,hole,Y,12)
    goal=168-26*i
    turn=(rest-1.6*i)-goal
    late=i*.35
    action(j,(3,(0,-3,0)),(11+round(late),(0,turn+7,0)),(15+round(late*.6),(0,turn-3,0)),(19,(0,turn,0)))
for i in range(N): leaf(i)
select(root)
barrel('Tail pin',PV-Y*.02,.12,.1,brass,Y,16)
cord('Tail root',[(-.1,.2,1.0),(-.12,.4,1.2),tuple(PV)],(.24,.17,.1),deep,8,12)

body=joint('body',(0,.05,.75))
action(body,(4,(2,2,0)),(11,(-4,-3,0),(0,0,.03)),(19,(-3,-2,0),(0,0,.02)))
loft('Hips',[(.5,.0,.05,.36,.32),(.64,.0,.03,.55,.45),(.8,.0,.0,.58,.48)],fur,26)
loft('Waistcoat',[(.68,.0,-.14,.46,.36),(.9,.0,-.17,.5,.41),(1.15,.01,-.17,.48,.4),(1.4,.03,-.14,.41,.35),(1.64,.05,-.09,.3,.29),(1.78,.06,-.06,.24,.24)],plum,26)
loft('Long coat',[(.6,.0,.12,.68,.44),(.85,.0,.11,.74,.47),(1.1,.0,.09,.72,.46),(1.38,.03,.07,.63,.42),(1.62,.05,.04,.48,.35),(1.76,.06,.0,.34,.28)],navy,28)
plume('Shirt front',[(.05,-.35,1.72),(.02,-.52,1.35),(.0,-.53,.9)],[.1,.2,.15],.4,cream,12,10)
for s in sides:
    plume('Coat lapel',[(.05+s*.1,-.36,1.74),(.03+s*.34,-.52,1.42),(.02+s*.2,-.62,1.08)],[.05,.13,.02],.4,night,12,9)
    plume('Coat tail',[(s*.42,-.2,.86),(s*.6,-.24,.6),(s*.66,-.05,.36)],[.17,.2,.05],.4,night,9,9)
    for k in range(3): ball('Coat button',(.02+s*(.3+.02*k),-.56+.02*k,1.16-.15*k),(.045,.03,.045),gold,10)
    # Bow tie
    plume('Bow tie',[(.06,-.42,1.7),(.06+s*.12,-.47,1.72),(.06+s*.2,-.42,1.7)],[.03,.08,.07],.5,crimson,6,8)
ball('Bow knot',(.06,-.47,1.7),(.045,.04,.05),crimson,9)
cord('Watch chain',[(-.2,-.5,1.12),(-.02,-.66,.98),(.22,-.5,1.12)],(.014,.016,.014),gold,12,6)

def sleeve(o,pts,hand,part):
    cord('Sleeve',pts,(.2,.18,.14),navy,12,13)
    d=(V(hand)-V(pts[-1])).normalized()
    barrel('Cuff',V(pts[-1])+d*.02,.15,.1,night,d,16)
    barrel('Cuff braid',V(pts[-1])+d*.06,.158,.028,gold,d,16)
    ball('Paw',hand,(.14,.12,.14),tan,14)
# Trailing hand keeps a furled baton under his arm.
sleeve(None,[(-.46,-.02,1.5),(-.8,-.08,1.25),(-.72,-.36,1.08)],(-.62,-.44,1.04),None)
line('Furled baton',(-.98,-.4,.98),(-.22,-.6,1.12),.045,cane,10)
for q,g in ((-.98,.98),): ball('Baton cap',(-.99,-.4,.98),(.065,.065,.065),gold,10)
ball('Baton cap',(-.21,-.6,1.12),(.06,.06,.06),gold,10)
S=V((.5,-.03,1.5))
arm=joint('arm_east',tuple(S),body)
action(arm,(4,(0,5,0)),(12,(-14,-108,0)),(15,(-10,-96,0)),(19,(-12,-101,0)))
ball('Shoulder',S,(.2,.2,.2),navy,14)
sleeve(None,[S,(.82,-.06,1.32),(.98,-.2,1.0)],(1.02,-.24,.86),None)
for k in (-1,0,1): cord('Webbed finger',[(1.02+k*.05,-.26,.82),(1.03+k*.08,-.3,.72),(1.03+k*.1,-.3,.66)],(.045,.045,.02),tan,6,8)

H=V((.07,-.04,1.8))
head=joint('head',tuple(H),body)
action(head,(4,(4,0,0)),(12,(-9,6,0),(0,0,.05)),(15,(-5,3,0),(0,0,.03)),(19,(-6,4,0),(0,0,.035)))
q=V((.09,-.1,2.16))
ball('Platypus head',q,(.56,.47,.46),fur,28)
ball('Crown',q+V((0,.05,.1)),(.52,.44,.42),deep,22)
for s in sides:
    ball('Cheek',q+V((s*.3,-.24,-.14)),(.24,.2,.2),tan,16)
    p=q+V((s*.25,-.36,.1))
    ball('Eye patch',p+Y*.07,(.19,.1,.18),tan,14)
    eye(p,.15,pearl,iris,ink,spark,-s*.1,20)
    cord('Brow',[p+V((-s*.13,-.05,.205)),p+V((0,-.09,.215)),p+V((s*.16,-.01,.1))],(.014,.028,.01),deep,9,7)
def beak(name,z,w,l,t,mat,lift=0):
    out=[]
    for i in range(15):
        a=pi+pi*i/14
        x=w*cos(a)
        k=abs(sin(a))**.62
        out.append((x*(1-.16*(k<.5)*(1-k)),-.3-l*k))
    n=len(out)
    top=[q+V((x,y,z+t+lift*(1-((y+.3)/-l)))) for x,y in out]
    low=[q+V((x,y,z-t)) for x,y in out]
    crown=[q+V((x*.6,-.3+(y+.3)*.72,z+t+.05+lift*(1-.72*((y+.3)/-l)))) for x,y in out]
    f=[(i,i+1,n+i+1,n+i) for i in range(n-1)]
    f=[tuple(reversed(x)) for x in f]+[(i,i+1,2*n+i+1,2*n+i) for i in range(n-1)]+[tuple(range(2*n,3*n)),tuple(reversed(range(n,2*n)))]+[(0,2*n,3*n-1,n-1),(0,n-1,2*n-1,n)]
    mesh(name,top+low+crown,f,mat,bevel=.012)
beak('Upper bill',-.13,.52,.52,.035,bill,.09)
for s in sides: ball('Nostril',q+V((s*.09,-.6,-.02)),(.028,.035,.018),hole,8)
# The punch: a steel stud above a matching hole.
barrel('Punch plate',q+V((0,-.71,-.082)),.12,.035,steel,Z,18)
barrel('Punch hole',q+V((0,-.71,-.062)),.06,.02,hole,Z,14)
jaw=joint('bill',tuple(q+V((0,-.3,-.2))),head)
action(jaw,(3,zero),(7,(3,0,0)),(12,(27,0,0)),(19,(20,0,0)))
beak('Lower bill',-.225,.46,.46,.03,under)
barrel('Punch stud',q+V((0,-.68,-.185)),.055,.05,steel,Z,14)
ball('Tongue',q+V((0,-.5,-.185)),(.2,.2,.03),crimson,14)

# Peaked cap with a plain gilt button.
select(head)
o=q+V((0,.05,.385))
loft('Cap band',[(o.z-.03,o.x,o.y,.5,.42),(o.z+.13,o.x,o.y,.5,.42)],crimson,28)
for z in (-.03,.13): arc('Band braid',o+Z*z,.5,.018,gold,n=28,h=.42)
loft('Cap crown',[(o.z+.12,o.x,o.y,.49,.41),(o.z+.24,o.x,o.y-.02,.63,.52),(o.z+.36,o.x,o.y,.62,.52),(o.z+.44,o.x,o.y+.03,.45,.38),(o.z+.46,o.x,o.y+.03,.1,.1)],navy,30)
arc('Cap piping',o+V((0,-.01,.3)),.635,.018,gold,n=30,h=.525)
vs=[]
for k in range(4):
    t=k/3
    for i in range(13):
        a=pi*(1.12+.76*i/12)
        vs.append(o+V(((.48+.06*t)*cos(a),(.4+.24*t)*sin(a),.0-.11*t*t)))
f=m.panels(13,4,False)
mesh('Cap peak',vs+[v-Z*.03 for v in vs],f+[tuple(reversed([j+52 for j in x])) for x in f],ink,smooth=True)
sweep('Peak edge',[vs[39+i] for i in range(13)],.02,gold,6)
barrel('Cap button',o+V((0,-.435,.06)),.075,.04,gold,Y,16)
ball('Button centre',o+V((0,-.46,.06)),(.035,.02,.035),brass,9)
save()
