# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Double-Crowned Sphinx sits square to the road, one paw on each stair.
A tall stepped crown nests inside a wide flat one. Both wear the same gold,
lapis and wear marks. Neither is lit, numbered or larger in importance."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='the-double-crowned-sphinx'
start(slug,3.95,(0,0,1.62))
root=subject(slug,'Lower the second crown',{'W12':['losses','2']},
             'When the second shown loss takes her last crossing to another area, let the tall crown sink inside the '
             'wide one and close her eyes halfway. After one loss both stay up. The wide crown never moves on its own.')
sand=col('Sandstone','dfa565')
light=col('Sunlit stone','f4cb8e')
pale=col('Muzzle stone','ffe6bd',glow=.05)
umber=col('Carved line','9a5a32')
rust=col('Red stone','b4552f')
gold=col('Gilt','f3b840',.5,.06)
brass=col('Brass','b8742c',.5)
lapis=col('Lapis','23479a')
deep=col('Lapis shade','15285c')
turq=col('Turquoise','2fa7a0')
cream=col('Cream inlay','fff0cc')
nose=col('Nose','8f3f35')
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Topaz iris','c98a1e',.2,.16)
ink=col('Lacquer','1a1418',.1)
spark=col('Glint','fffbe9',glow=1.2)

# Two landings of the same cut stone. Only their heights differ.
block('Low stair',(-.72,-.34,.09),(1.34,1.0,.18),light,.03)
block('Low riser',(-.72,-.845,.09),(1.2,.02,.07),umber,.005)
block('High stair',(.72,-.34,.24),(1.34,1.0,.48),light,.03)
block('High riser',(.72,-.845,.24),(1.2,.02,.07),umber,.005)
block('Seat',(0,.42,.16),(2.7,.95,.32),sand,.04)

# Seated lion: deep haunches, upright chest and two straight forelegs.
for s in sides:
    ball('Haunch',(s*.74,.28,.82),(.52,.58,.62),sand,22,(0,s*.14,0))
    for k in range(2): cord('Haunch line',[(s*(.62+.14*k),-.26+.07*k,1.02),(s*(.98+.08*k),-.2+.08*k,.86),(s*(.98+.08*k),-.2+.09*k,.55)],(.008,.018,.008),umber,10,5)
loft('Upright chest',[(.3,0,.1,.66,.5),(.6,0,.05,.68,.52),(1.0,0,-.02,.64,.5),(1.4,0,.0,.54,.44),(1.75,0,.05,.4,.36)],sand,28)
for s,top in ((-1,.18),(1,.48)):
    x=s*.52
    loft('Foreleg',[(top+.08,x,-.52,.2,.2),(top+.4,x,-.45,.185,.2),(1.02,x*.98,-.34,.23,.25),(1.36,x*.88,-.2,.25,.26)],light,18)
    ball('Paw',(x,-.68,top+.13),(.29,.26,.135),light,18)
    for j in range(3):
        ball('Toe',(x+(j-1)*.17,-.87,top+.105),(.092,.1,.1),pale,12)
        line('Claw line',(x+(j-1)*.17,-.965,top+.12),(x+(j-1)*.17,-.965,top+.05),.012,umber,6)
    arc('Paw band',(x,-.5,top+.38),.205,.03,lapis,n=20)
    arc('Paw gilt',(x,-.5,top+.44),.2,.018,gold,n=20)
tail=[(1.02,.42,.45),(1.46,.3,.42),(1.42,.28,1.0),(1.24,.3,1.24)]
cord('Tail',tail,(.075,.07,.055,.05),sand,16,9)
loft('Tail tuft',[(1.14,1.29,.29,.05,.05),(1.24,1.27,.29,.12,.11),(1.38,1.25,.29,.09,.08),(1.52,1.22,.29,.01,.01)],rust,12)
# Broad collar in five plain courses.
for i,c in enumerate([gold,lapis,cream,turq,gold]):
    arc('Collar course',(0,-.44-.012*i,1.42),.2+.055*i,.034,c,pi*1.0,pi*2.0,u=X,v=(Z*.97+Y*.1).normalized(),n=24,h=.2+.075*i)

head=joint('head',(0,.02,1.62))
action(head,(5,(-2,0,0),(0,0,.01)),(14,(6,0,0),(0,-.01,-.03)),(19,(5,0,0),(0,-.01,-.025)))
# Striped headcloth, wide at the jaw and squared off at the shoulder.
for s in sides:
    for i in range(7):
        z=1.42+.155*i
        w=.36-.012*abs(i-1.5)
        x=s*(.9-.02*i-.012*i*i)
        block('Headcloth stripe',(x,-.08+.012*i,z),(w,.44,.152),lapis if i%2==0 else gold,.03,(0,s*(-.1),0))
    block('Headcloth hem',(s*.92,-.08,1.325),(.4,.47,.05),turq,.015)
ball('Headcloth back',(0,.18,1.86),(.84,.44,.58),deep,22)
ball('Lion head',(0,-.18,1.95),(.68,.5,.56),light,28)
for s in sides:
    ball('Round ear',(s*.7,-.1,2.3),(.15,.1,.17),sand,14,(0,s*.5,0))
    ball('Ear shade',(s*.7,-.17,2.29),(.09,.05,.11),rust,12,(0,s*.5,0))
    ball('Whisker pad',(s*.17,-.62,1.72),(.225,.17,.165),pale,18)
    p=V((s*.29,-.585,2.03))
    ball('Eye hollow',p+Y*.05,(.185,.09,.17),umber,16)
    eye(p,.142,pearl,iris,ink,spark,-s*.06,20)
    cord('Kohl line',[p+V((-s*.13,-.05,-.03)),p+V((s*.02,-.12,-.16)),p+V((s*.17,-.03,-.03)),p+V((s*.34,.12,-.05))],(.012,.022,.026,.006),deep,14,7)
    cord('Carved brow',[p+V((-s*.17,-.05,.1)),p+V((s*.0,-.09,.27)),p+V((s*.24,.0,.17))],(.022,.05,.012),umber,11,8)
    for j in range(3): cord('Whisker',[(s*.25,-.76,1.72+.045*j),(s*.5,-.72,1.72+.07*j),(s*.68,-.6,1.66+.09*j)],(.011,.009,.003),cream,8,5)
    for j in range(3): ball('Whisker pit',(s*(.13+.07*j),-.785+.02*j,1.7+.035*(j%2)),(.014,.01,.014),umber,6)
loft('Nose bridge',[(1.86,0,-.62,.14,.09),(2.02,0,-.6,.1,.08),(2.2,0,-.56,.08,.06)],pale,14)
ball('Broad nose',(0,-.76,1.86),(.135,.075,.085),nose,14)
ball('Nose light',(-.035,-.825,1.89),(.03,.012,.016),cream,6)
cord('Riddle smile',[(-.25,-.7,1.64),(-.11,-.81,1.56),(0,-.8,1.66),(.11,-.81,1.56),(.25,-.7,1.64)],(.01,.018,.016,.018,.01),ink,16,6)
loft('Chin beard',[(1.2,0,-.63,.05,.045),(1.3,0,-.62,.09,.07),(1.5,0,-.58,.075,.07)],lapis,12)
for z in (1.27,1.35,1.43): arc('Beard band',(0,-.612,z),.093-.02*abs(z-1.33)*4,.012,gold,n=14,h=.074)
def lid(e,r):
    """Hollow stone lid, high and calm in the rest pose."""
    n,rows=16,[]
    for i in range(8):
        a=radians(34)+(pi*.8)*i/7
        for k in range(n+1):
            b=pi*(k/n-.5)
            v=V((sin(b)*1.17,-cos(b)*cos(a)*1.08,cos(b)*sin(a)*1.22))*r
            rows.append(e+X*v.x-F*v.y+U*v.z)
    faces=[tuple(reversed(f)) for f in m.panels(n+1,8,False)]
    a,b,c=(rows[i] for i in faces[len(faces)//2][:3])
    if (b-a).cross(c-a).dot(a-e)<0: faces=[tuple(reversed(f)) for f in faces]
    mesh('Stone lid',rows,faces,sand,smooth=True)
    sweep('Lid line',rows[:n+1],.017,deep,6)

# The wide flat crown: an open ring, so the tall one can sink into it.
def ring(name,rows,mat,n=40):
    vs=[(a*cos(tau*i/n),y+b*sin(tau*i/n),z) for z,y,a,b in rows for i in range(n)]
    return mesh(name,vs,m.panels(n,len(rows)),mat,smooth=False)
cy=-.1
ring('Wide crown',[(2.3,cy,.6,.44),(2.36,cy,.72,.5),(2.68,cy,.88,.58),(2.72,cy,.88,.58),(2.72,cy,.8,.51),(2.52,cy,.72,.46),(2.5,cy,.02,.02)],gold)
for z,a,b,c in ((2.4,.745,.515,lapis),(2.71,.86,.565,brass)): arc('Wide crown band',(0,cy,z),a,.032,c,n=40,h=b)
for i in range(16):
    a=tau*(i+.5)/16
    if sin(a)<.35:
        for z,k,r,c in ((2.55,.808,.052,lapis),(2.55,.816,.024,cream)):
            ball('Wide crown inlay',(k*cos(a),cy+k*.68*sin(a),z),(r,r*.8,r*1.5),c,9)
for s in sides: line('Crown tie',(s*.6,-.28,2.34),(s*.68,-.2,2.16),.03,brass,7)

tall=joint('tall_crown',(0,cy,2.5),head)
action(tall,(4,zero,(0,0,.035)),(13,zero,(0,.02,-.8)),(15,zero,(0,.02,-.765)),(19,zero,(0,.02,-.785)))
for i,(w,d,z,h) in enumerate([(.86,.56,2.62,.42),(.62,.42,2.98,.32),(.4,.3,3.26,.26)]):
    block('Stepped crown',(0,cy,z),(w,d,h),gold,.03)
    block('Stepped band',(0,cy,z+h/2-.05),(w+.03,d+.03,.055),brass,.01)
    n=(4,3,2)[i]
    for k in range(n):
        x=(k-(n-1)/2)*.19
        for r,c,y in ((.05,lapis,0),(.024,cream,-.012)):
            ball('Tall crown inlay',(x,cy-d/2-.008+y,z-.02),(r,r*.45,r*1.5),c,9)
for s,key in ((-1,'lid_l'),(1,'lid_r')):
    e=V((s*.29,-.6,2.035))
    j=joint(key,e,head)
    action(j,(5,(-6,0,0)),(14,(38,0,0)),(19,(33,0,0)))
    lid(e,.145)
save()
