# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Lord Local Preference, a violet mantis on four thin legs. A three-cornered
face, a powdered wig and two flat forearms folded shut. His wings hang behind
him like coat tails. The treaty sash is the room's. He wears no sash."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='lord-local-preference'
start(slug,3.85,(0,0,1.65))
root=subject(slug,'Rise without the sash',{'W14':['vote','P']},
             'When the rehearsal shows the vote without the treaty, unfold both forearms and open all four wings at once. '
             'Both sides open equally, so he favours neither banner. Under the treaty, before a vote and in the filed report he stays folded.')
violet=col('Violet shell','8a55c4')
orchid=col('Orchid edge','c795ea')
plum=col('Plum shell','55297f')
night=col('Night robe','2c1746')
lilac=col('Lilac wing','a873dd')
mauve=col('Mauve wing','7a3fae')
pink=col('Wing blush','ee9fd2')
cream=col('Powdered wig','fff3df',glow=.08)
curl=col('Wig shade','d9c3a9')
gold=col('Gilt','ffca57',.55,.12)
brass=col('Brass','c97b2e',.5)
bone=col('Comb tooth','ffe7bd')
lace=col('Lace','fffaf0',glow=.1)
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Gold iris','e2902a',.2,.2)
ink=col('Lacquer','17101f',.1)
spark=col('Glint','fffbe9',glow=1.2)

# Four thin legs stay planted under a drooping abdomen.
for s in sides:
    for x,y,k in ((1.02,-.3,.62),(.86,.34,.5)):
        hip=V((s*.14,.04,1.0))
        knee=V((s*k,y*.55,1.2 if y<0 else 1.1))
        foot=V((s*x,y,.045))
        line('Thigh',hip,knee,.075,violet,11,.05)
        ball('Knee',knee,.068,gold,12)
        line('Shin',knee,foot,.048,plum,10,.026)
        cord('Slipper',[foot+V((-s*.05,.05,0)),foot+V((0,-.04,.02)),foot+V((s*.05,-.16,-.012))],(.045,.055,.02),night,8,9)
        ball('Slipper buckle',foot+V((s*.01,-.075,.04)),(.03,.02,.02),gold,8)
loft('Abdomen',[(.32,0,.17,.05,.05),(.45,0,.16,.19,.17),(.7,0,.12,.27,.24),(.95,0,.08,.24,.22),(1.12,0,.05,.17,.17)],violet,20)
for z,r in ((.47,.205),(.62,.255),(.78,.275),(.93,.25)): arc('Segment ring',(0,.12-.03*(z-.5),z),r,.016,orchid,n=26,h=r*.92)

body=joint('body',(0,.05,1.02))
action(body,(5,(4,0,0),(0,0,-.05)),(13,(-6,0,0),(0,0,.06)),(16,(-3,0,0),(0,0,.035)),(19,(-4,0,0),(0,0,.04)))
loft('Long thorax',[(.98,0,.05,.2,.18),(1.15,0,.03,.24,.21),(1.45,0,.01,.22,.2),(1.8,0,-.01,.25,.21),(1.98,0,-.02,.19,.17),(2.2,0,-.03,.1,.1)],violet,22)
loft('Robe yoke',[(1.52,0,.02,.27,.25),(1.72,0,.01,.36,.27),(1.9,0,-.01,.37,.25),(2.02,0,-.02,.2,.18)],night,24)
for s in sides:
    cord('Robe front',[(s*.17,-.16,1.96),(s*.3,-.29,1.7),(s*.2,-.29,1.3),(s*.13,-.2,1.06)],(.045,.075,.07,.03),night,16,9)
    cord('Robe braid',[(s*.12,-.2,1.95),(s*.22,-.33,1.68),(s*.14,-.325,1.3),(s*.09,-.23,1.08)],(.016,.02,.02,.012),gold,16,7)
for k in range(4): ball('Robe button',(0,-.245+.012*k,1.55-.13*k),(.035,.024,.035),gold,10)
for k in range(3):
    for i in range(5-k):
        x=(i-(4-k)/2)*.1
        plume('Lace jabot',[(x*.6,-.2,2.03-.1*k),(x,-.29,1.94-.1*k),(x*1.15,-.27,1.84-.1*k)],[.035,.075,.05],.3,lace if (i+k)%2 else cream,7,8)

# Four wings hang together at rest and open as one fan.
def wing(s,name,length,wide,lay,open_,mat,edge,y):
    A=V((s*.13,y,1.62))
    j=joint(name+('_l' if s<0 else '_r'),tuple(A),body)
    action(j,(5,(0,s*5,0)),(13,(0,-s*(open_-lay+8),0)),(16,(0,-s*(open_-lay-4),0)),(19,(0,-s*(open_-lay),0)))
    d=V((s*sin(radians(lay)),0,-cos(radians(lay))))
    o=V((-d.z*s,0,d.x*s))
    def at(t,w,h=0): return A+d*length*t+o*wide*w-Y*h
    plume('Wing',[at(0,0),at(.3,.25),at(.75,.35),at(1,-.1)],[.05,wide*1.15,wide*1.3,wide*.12],.1,edge,17,12)
    plume('Wing panel',[at(.05,0,.03),at(.32,.24,.045),at(.74,.32,.045),at(.94,-.05,.03)],[.03,wide*.92,wide*1.04,.02],.1,mat,17,12)
    for w in (-.55,-.1,.4): cord('Wing vein',[at(.04,0,.05),at(.4,w*.7,.085),at(.84,w*.5,.06)],(.012,.014,.004),gold if w==-.1 else edge,10,6)
    if name=='hind':
        c=at(.62,.22,.085)
        ball('Wing eye',c,(.115,.018,.115),night,18)
        ball('Wing eye ring',c-Y*.012,(.08,.016,.08),gold,16)
        ball('Wing eye heart',c-Y*.024,(.045,.014,.045),pink,12)
for s in sides:
    wing(s,'hind',1.12,.29,14,98,mauve,pink,.26)
    wing(s,'fore',1.22,.28,20,145,lilac,plum,.2)

# Two flat forearms, folded shut at rest.
for s in sides:
    A=V((s*.29,-.08,1.82))
    E=V((s*.7,-.27,1.42))
    H=V((s*.27,-.44,1.98))
    side='l' if s<0 else 'r'
    arm=joint('arm_'+side,tuple(A),body)
    action(arm,(5,(0,s*8,0)),(13,(0,-s*38,0)),(16,(0,-s*29,0)),(19,(0,-s*32,0)))
    ball('Shoulder boss',A,(.13,.12,.13),gold,14)
    line('Upper arm',A,E,.085,plum,12,.075)
    ball('Elbow',E,.105,gold,14)
    fore=joint('forearm_'+side,tuple(E),arm)
    action(fore,(5,(0,-s*5,0)),(13,(0,s*96,0)),(16,(0,s*84,0)),(19,(0,s*88,0)))
    d=H-E
    plume('Flat forearm',[E,E+d*.35+V((s*.06,0,0)),E+d*.7+V((s*.03,0,0)),H],[.06,.16,.135,.04],.45,orchid,15,12)
    plume('Forearm face',[E+d*.08-Y*.06,E+d*.36+V((s*.05,-.075,0)),E+d*.68+V((s*.025,-.07,0)),E+d*.92-Y*.03],[.03,.095,.08,.015],.3,violet,13,10)
    inward=V((-s*.75,-.1,-.45)).normalized()
    for k in range(5):
        p=E+d*(.22+.145*k)+inward*(.12-.012*k)
        line('Comb tooth',p,p+inward*.095+d.normalized()*.03,.028,bone,7,.004)
    cord('Folded claw',[H,H+V((s*.05,-.05,.07)),H+V((s*.13,-.06,-.02)),H+V((s*.15,-.05,-.2))],(.045,.045,.035,.006),plum,11,9)

head=joint('head',(0,-.04,2.16),body)
action(head,(5,(5,0,0),(0,0,-.02)),(13,(-7,0,0),(0,0,.03)),(19,(-4,0,0),(0,0,.02)))
q=V((0,-.1,2.52))
loft('Three-cornered face',[(q.z-.34,0,q.y-.1,.075,.07),(q.z-.24,0,q.y-.07,.16,.14),(q.z-.05,0,q.y-.02,.33,.22),(q.z+.13,0,q.y,.47,.25),(q.z+.25,0,q.y+.02,.42,.23),(q.z+.32,0,q.y+.03,.2,.14)],violet,26,.9)
cord('Mouth',[q+V((-.09,-.2,-.2)),q+V((0,-.225,-.235)),q+V((.09,-.2,-.2))],(.006,.014,.006),night,9,6)
for s in sides: cord('Palp',[q+V((s*.05,-.17,-.29)),q+V((s*.1,-.22,-.36)),q+V((s*.06,-.23,-.4))],(.02,.022,.01),orchid,7,7)
cord('Nose ridge',[q+V((0,-.24,.08)),q+V((0,-.245,-.03)),q+V((0,-.2,-.13))],(.02,.032,.012),orchid,8,8)
for s in sides:
    p=q+V((s*.4,-.13,.13))
    ball('Eye socket',p+V((s*.02,.05,0)),(.245,.17,.255),plum,20,(0,s*.35,0))
    eye(p,.205,pearl,iris,ink,spark,-s*.16,22)
    cord('Heavy lid',[p+V((-s*.2,-.07,.1)),p+V((-s*.02,-.18,.21)),p+V((s*.2,-.05,.16))],(.02,.05,.02),night,11,9)
    cord('Lash',[p+V((s*.17,-.07,.17)),p+V((s*.27,-.05,.21)),p+V((s*.33,-.02,.29))],(.02,.016,.003),night,7,6)
# A powdered wig that ends above the eyes, with two rolls at each side.
ball('Wig crown',q+V((0,.05,.36)),(.36,.27,.17),cream,24)
loft('Wig fall',[(q.z-.5,0,q.y+.2,.44,.09),(q.z-.3,0,q.y+.2,.58,.13),(q.z,0,q.y+.18,.62,.14),(q.z+.25,0,q.y+.15,.5,.16),(q.z+.42,0,q.y+.1,.3,.15)],curl,24,.85)
for i in range(7):
    x=-.3+.1*i
    cord('Wig wave',[q+V((x*.8,-.19+abs(x)*.25,.31)),q+V((x*.95,-.12,.46-abs(x)*.2)),q+V((x*.7,.12,.5-abs(x)*.2))],(.045,.07,.035),cream if i%2 else curl,8,8)
for s in sides:
    for k in range(3):
        c=q+V((s*(.55-.05*k),.08,-.12-.165*k))
        barrel('Wig roll',c,.095,.2,cream,Y,16)
        arc('Roll line',c-Y*.105,.055,.012,curl,u=X,v=Z,n=14)
    barrel('Roll ribbon',q+V((s*.45,.08,-.57)),.03,.05,gold,Z,10)
    tip=[q+V((s*.1,-.03,.46)),q+V((s*.2,-.05,.68)),q+V((s*.42,-.05,.76)),q+V((s*.64,-.04,.58))]
    cord('Antenna',tip,(.024,.02,.016,.012),gold,15,7)
    ball('Antenna bead',tip[-1],.04,pink,10)
save()
