# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Hexadecimal Hector the Sixteen-Horned Stag. Indigo and front-facing, with two
fans of eight aqua blades. Every blade has the same finish, size and four plain
facets. None carries a digit, a rune or a shade that sets it apart."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='hexadecimal-hector-the-sixteen-horned-stag'
start(slug,4.35,(0,0,1.8))
root=subject(slug,'Rear beside the open gate',{'W19':['open','true']},
             'When O19 is filed and the room shows its gates open, rise from the bow, rear and spread both fans. '
             'Before that he bows the same way for every inscription, right or wrong.')
indigo=col('Indigo coat','4a46b8',glow=.05)
deep=col('Night coat','28246e')
violet=col('Violet ruff','8b62d6',glow=.04)
lilac=col('Lilac ruff','c3a4f2',glow=.05)
snow=col('Star blaze','f4f1ff',glow=.14)
aqua=col('Aqua horn','37e3dc',.05,.3)
foam=col('Horn light','c4fff6',.05,.55)
shade=col('Horn shade','158f9f',.05,.12)
rim=col('Horn outline','120f3d')
gold=col('Gilt','ffca57',.55,.12)
brass=col('Brass','c97b2e',.5)
hoof=col('Hoof','1b1a35')
band=col('Anklet','ffd27a',.4,.15)
nose=col('Nose','1d1a33')
blush=col('Inner ear','f3a5c8')
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Aqua iris','2fc4c9',.1,.3)
ink=col('Lacquer','12112a',.1)
spark=col('Glint','fffbe9',glow=1.2)

# Hind legs stay planted.
for s in sides:
    ball('Haunch',(s*.42,.4,.66),(.25,.36,.36),deep,20)
    cord('Hind shank',[(s*.42,.4,.62),(s*.62,.48,.4),(s*.46,.22,.14)],(.26,.14,.085),indigo,11,12)
    barrel('Anklet',(s*.47,.25,.2),.105,.06,band,n=14)
    barrel('Hind hoof',(s*.45,.18,.075),.14,.15,hoof,n=14,end=.1)
plume('Tail',[(.0,.62,.85),(.16,.68,.7),(.2,.68,.5)],[.08,.12,.01],.6,lilac,8,8)

B=V((0,.42,.8))
body=joint('body',tuple(B))
action(body,(4,(1,0,0),(0,.02,.045)),(12,(-32,0,0),(0,-.08,.175)),(15,(-27,0,0),(0,-.08,.14)),(19,(-29,0,0),(0,-.08,.15)))
sweep('Barrel',[(0,.46,.78),(0,.36,.9),(0,.12,1.04),(0,-.08,1.16),(0,-.2,1.3)],[.26,.45,.5,.46,.34],indigo,24)
ball('Bright chest',(0,-.36,1.1),(.33,.26,.4),lilac,20)
sweep('Pale belly',[(0,-.3,1.0),(0,-.16,.76),(0,.12,.58),(0,.42,.5)],[.3,.32,.29,.2],lilac,18)
for r in range(3):
    for i in range(7-r):
        x=(i-(6-r)/2)*.17
        z=1.52-.2*r
        plume('Winter ruff',[(x*.8,-.34-.05*r,z),(x*1.1,-.56-.03*r,z-.12),(x*1.15,-.5-.02*r,z-.36)],[.05,.1,.006],.55,[violet,snow,lilac][(i+r)%3],8,8)
cord('Throat',[(0,-.08,1.2),(0,-.2,1.5),(0,-.24,1.72)],(.42,.34,.28),indigo,9,18)
# Forelegs reach the floor in the bow, then tuck.
for s in sides:
    K=V((s*.4,-.24,1.1))
    k='west' if s<0 else 'east'
    leg=joint('foreleg_'+k,tuple(K),body)
    action(leg,(4,(-2,0,0)),(12,(-66-9*s,s*-14,0)),(19,(-58-9*s,s*-12,0)))
    ball('Shoulder',K,(.21,.24,.3),indigo,18)
    J=V((s*.45,-.42,.62))
    cord('Upper foreleg',[K,(s*.46,-.36,.85),J],(.19,.14,.1),indigo,9,12)
    shin=joint('shin_'+k,tuple(J),leg)
    action(shin,(4,(0,0,0)),(12,(104,0,0)),(19,(94,0,0)))
    ball('Knee',J,(.12,.12,.13),violet,13)
    cord('Lower foreleg',[J,(s*.45,-.42,.36),(s*.45,-.44,.16)],(.1,.08,.075),indigo,8,11)
    barrel('Anklet',(s*.45,-.44,.22),.1,.06,band,n=14)
    barrel('Fore hoof',(s*.45,-.46,.075),.135,.15,hoof,n=14,end=.095)

H=V((0,-.22,1.66))
head=joint('head',tuple(H),body)
action(head,(4,(5,0,0)),(12,(12,0,0),(0,0,.03)),(15,(19,0,0),(0,0,.02)),(19,(16,0,0),(0,0,.02)))
q=V((0,-.28,1.9))
ball('Noble head',q,(.4,.36,.4),indigo,26)
cord('Long face',[q+V((0,-.1,.05)),q+V((0,-.38,-.14)),q+V((0,-.5,-.33))],(.33,.26,.18),indigo,11,18)
plume('Star blaze',[q+V((0,-.3,.34)),q+V((0,-.5,.08)),q+V((0,-.64,-.2))],[.05,.12,.09],.4,snow,11,10)
ball('Muzzle',q+V((0,-.52,-.35)),(.21,.17,.16),snow,18)
ball('Nose',q+V((0,-.67,-.29)),(.12,.07,.08),nose,14)
ball('Nose shine',q+V((-.035,-.73,-.26)),(.028,.012,.014),spark,7)
cord('Kind mouth',[q+V((-.13,-.62,-.42)),q+V((0,-.68,-.47)),q+V((.13,-.62,-.42))],(.006,.012,.006),nose,9,6)
for s in sides:
    p=q+V((s*.255,-.27,.06))
    ball('Eye shade',p+Y*.05,(.165,.09,.165),deep,14)
    eye(p,.135,pearl,iris,ink,spark,-s*.1,20)
    cord('Lash',[p+V((-s*.1,-.06,.13)),p+V((s*.03,-.09,.165)),p+V((s*.17,-.02,.1))],(.012,.026,.008),ink,9,7)
    plume('Leaf ear',[q+V((s*.3,.04,.1)),q+V((s*.52,.0,.08)),q+V((s*.74,-.02,-.06))],[.06,.14,.008],.5,indigo,10,9)
    plume('Ear silk',[q+V((s*.36,-.05,.09)),q+V((s*.52,-.085,.07)),q+V((s*.68,-.07,-.03))],[.02,.075,.004],.3,blush,9,7)
    for k in range(3): ball('Star freckle',q+V((s*(.26+.05*k),-.33+.03*k,-.13+.03*k)),.018,snow,6)
for i in range(5): plume('Forelock',[q+V((.07*(i-2),-.12,.36)),q+V((.09*(i-2),-.3,.38)),q+V((.075*(i-2),-.38,.22))],[.03,.05,.004],.6,violet if i%2 else lilac,8,7)

def blade(a,d,length):
    """A four-sided spindle in front of a slightly larger dark one."""
    d=V(d).normalized()
    side=Y.cross(d).normalized()
    def prism(w,t,l0,l1,y,mats):
        e0,e1=a+d*l0+Y*y,a+d*l1+Y*y
        mid=a+d*(l0+(l1-l0)*.62)+Y*y
        ring=[mid-side*w,mid-Y*t,mid+side*w,mid+Y*t]
        base=[e0-side*w*.5,e0-Y*t*.5,e0+side*w*.5,e0+Y*t*.5]
        return e1,mid,ring,base
    for name,w,t,l0,l1,y,mm in (('Horn outline',.118,.03,0,length+.055,.05,(rim,rim)),('Horn blade',.08,.085,.03,length,0,(foam,aqua))):
        e1,mid,ring,base=prism(w,t,l0,l1,y,mm)
        # Left and right facets take two tones, the same on every blade.
        for k,(i,j) in enumerate(((0,1),(1,2),(2,3),(3,0))):
            mat=mm[0] if k==0 else mm[1] if k==1 else (rim if name=='Horn outline' else shade)
            mesh(name,[base[i],base[j],ring[j],ring[i],e1],[(0,1,2,3),(3,2,4)],mat)
for s in sides:
    k='west' if s<0 else 'east'
    O=q+V((s*.27,.05,.3))
    fan=joint('fan_'+k,tuple(O),head)
    DROOP=26
    action(fan,(4,(0,s*5,0)),(12,(0,-s*(DROOP+5),0)),(16,(0,-s*(DROOP-3),0)),(19,(0,-s*DROOP,0)))
    ball('Burr',O,(.12,.11,.1),brass,14)
    angles=[66-13.8*i-DROOP for i in range(8)]
    def polar(deg,r): return O+V((s*r*cos(radians(deg)),0,r*sin(radians(deg))))
    beam=[polar(angles[0]+9,.42)]+[polar(b,.46) for b in angles]+[polar(angles[-1]-8,.42)]
    sweep('Beam',[O]+[q+V((s*.13,.05,.26)),polar(sum(angles)/8,.46)],[.085,.075,.07],gold,10)
    sweep('Curved beam',beam,[.03]+[.062]*8+[.03],gold,9)
    # A dark web behind the lower two thirds keeps every horn apart from the gate.
    arcs=[angles[0]+7+(angles[-1]-angles[0]-14)*k/28 for k in range(29)]
    vs=[polar(a,.44)+Y*.085 for a in arcs]+[polar(a,1.06-.1*abs(cos(radians((a-angles[0])*180/13.8+90))))+Y*.085 for a in arcs]
    vs+=[v+Y*.03 for v in vs]
    q0=[(k,k+1,k+30,k+29) for k in range(28)]
    edge_=[(k,k+1) for k in range(28)]+[(28,57)]+[(k+1,k) for k in range(56,28,-1)]+[(29,0)]
    mesh('Night web',vs,q0+[tuple(reversed([j+58 for j in f])) for f in q0]+[(b_,a_,a_+58,b_+58) for a_,b_ in edge_],rim)
    for b in angles:
        root_=polar(b,.47)
        ball('Horn socket',polar(b,.5),(.062,.06,.062),brass,9)
        blade(root_,polar(b,1)-O,.86)
save()
