# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Janus holds two banks together. One broad skull carries two whole faces,
each looking out over its own bank. Every part is built once per side with the
same materials, so neither face, fan or paw can stand for one address family."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='janus-the-jaguar'
start(slug,4.5,(0,0,1.45))
root=subject(slug,'Open both fans',{'W23':['joined','true']},
             'When the reply returns through its own binding to the first caller, raise both faces together and open the '
             'folded rosettes into two equal fans. A synthesized address, a wrong binding or a failed trial leaves them folded. '
             'The two sides are mirror copies at every frame.')
fur=col('Aubergine fur','7a4495')
dusk=col('Deep fur','4b2766')
bloom=col('Heather fur','c08fcc',glow=.05)
cream=col('Muzzle','f6e3d4',glow=.08)
lilac=col('Breast','d9b4dc',glow=.04)
ring_=col('Rosette ring','2c1740')
pearl_=col('Rosette pearl','fff0c9',glow=.62)
petal=col('Fan blade','eab8ee',.04,.38)
petal2=col('Fan blade deep','c07ad8',.04,.3)
edge=col('Fan edge','ffd98a',.3,.32)
gold=col('Gorget','e3a63f',.5,.06)
goldlit=col('Gorget edge','ffdc8b',.45,.14)
nosec=col('Nose','3a1c3c',.08)
ear_=col('Inner ear','e58fb0',glow=.05)
claw=col('Claw','fff3de',glow=.08)
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Moss iris','9cc04a',.18,.2)
ink=col('Lacquer','150f1d',.1)
spark=col('Glint','fffbe9',glow=1.2)


def rosette(p,r,n,tone=ring_):
    """Five dark petals round a pearl, pressed flat against the normal n."""
    p,n=V(p),V(n).normalized()
    q=Y.rotation_difference(-n)
    for k in range(5):
        a=tau*k/5+pi/2
        ball('Rosette petal',p+q@V((r*.86*cos(a),0,r*.86*sin(a))),(r*.52,r*.26,r*.52),tone,6,q)
    ball('Rosette pearl',p+n*r*.12,(r*.5,r*.3,r*.5),pearl_,8,q)

# Four paws. A foreleg and a haunch brace each bank.
for s in sides:
    cord('Haunch',[(s*.4,.2,.86),(s*1.02,.36,.98),(s*1.5,.24,.62),(s*1.52,.22,.16)],(.46,.42,.27,.2),fur,12,16)
    ball('Hind paw',(s*1.6,.04,.13),(.27,.3,.13),bloom,18)
    for j in (-1,0,1):
        ball('Hind toe',(s*1.6+j*.13,-.22,.1),(.082,.1,.085),cream,10)
    cord('Foreleg',[(s*.5,.0,1.02),(s*.98,-.1,.92),(s*1.08,-.34,.5),(s*1.16,-.44,.16)],(.34,.31,.22,.185),fur,12,16)
    ball('Paw',(s*1.18,-.55,.15),(.3,.29,.15),bloom,20)
    for j in (-1,0,1):
        ball('Toe',(s*1.18+j*.155,-.79,.12),(.095,.1,.1),cream,12)
        line('Claw',(s*1.18+j*.155,-.86,.1),(s*1.18+j*.155,-.915,.045),.028,claw,7,.006)
    for p,n,r in [((s*1.4,-.03,.86),(s*.5,-1,.5),.085),((s*1.62,.0,.62),(s*.7,-1,.3),.07)]:
        rosette(p,r,n)
loft('Bridge of the back',[(.52,0,.06,.5,.36),(.7,0,.05,.78,.5),(1.0,0,.06,.86,.54),(1.28,0,.06,.74,.5),(1.5,0,.05,.52,.4)],fur,32)
ball('Breast',(0,-.3,.94),(.42,.3,.42),lilac,34)
# A plain gorget with one hinge in the middle.
for s in sides:
    cord('Gorget',[(s*.02,-.6,1.2),(s*.42,-.56,1.27),(s*.66,-.3,1.42)],(.075,.085,.05),gold,12,10)
    cord('Gorget edge',[(s*.02,-.65,1.15),(s*.42,-.62,1.2),(s*.68,-.35,1.37)],(.018,.02,.012),goldlit,12,6)
ball('Gorget hinge',(0,-.63,1.19),(.08,.06,.1),goldlit,14)

# Folded fans. Only the pearl hub shows until the caller hears back.
def blade(s,i,n,parent):
    key='fan_'+('l' if s<0 else 'r')+str(i)
    hub=V((s*.88,.44+.028*i,1.35))
    to=88-18*i                       # degrees out from upright
    size=1.12
    rest=174-1.5*i
    j=joint(key,tuple(hub),parent)
    d=V((s*sin(radians(rest)),0,cos(radians(rest))))
    w=V((d.z,0,-d.x))
    a=hub+d*.05
    pts=[]
    m_=9
    for k in range(m_+1):
        t=k/m_
        half=.035+.155*sin(pi*min(1,t*1.02)**1.5)**.8 if t<1 else .02
        pts.append((a+d*(size*t),half))
    ring=[p+w*h for p,h in pts]+[p-w*h for p,h in reversed(pts)]
    front=[p-Y*.014 for p in ring]
    back=[p+Y*.014 for p in ring]
    k=len(ring)
    faces=[tuple(range(k)),tuple(reversed(range(k,2*k)))]+[(q,k+q,k+(q+1)%k,(q+1)%k) for q in range(k)]
    mesh('Fan blade',front+back,faces if s>0 else [tuple(reversed(f)) for f in faces],petal if i%2==0 else petal2)
    sweep('Blade edge',[p-Y*.014 for p in ring],.018,edge,5,True)
    for t,r in ((.72,.088),(.47,.066),(.27,.045)): rosette(a+d*(size*t)-Y*.02,r,-Y)
    total=-(rest-to)*s
    action(j,(4,(0,s*2.5,0)),(7,(0,total*.12,0),(0,0,.05)),(14,(0,total*1.03,0),(0,0,.46)),(17,(0,total*.985,0),(0,0,.435)),(19,(0,total,0),(0,0,.45)))
for s in sides:
    for i in range(5): blade(s,i,5,root)
select(root)
for s in sides:
    ball('Shoulder',(s*.9,.2,1.24),(.36,.3,.34),fur,20)
    rosette((s*1.04,-.09,1.32),.12,(s*.25,-1,.4))

# One skull, two faces. The seam between them is a crest, not a border.
head=joint('head',(0,.12,1.5))
action(head,(5,(4,0,0),(0,0,-.03)),(13,(-7,0,0),(0,-.01,.09)),(16,(-4,0,0),(0,-.01,.07)),(19,(-5,0,0),(0,-.01,.075)))
turn=radians(33)
ball('Broad skull',(0,.12,2.0),(.86,.5,.58),fur,28)
for s in sides:
    n=V((s*sin(turn),-cos(turn),0))
    e=V((cos(turn),s*sin(turn),0))   # +X as the face sees it
    q=V((s*.56,-.06,1.98))
    K=1.17
    def at(a,b,c): return q+e*(s*a*K)+n*b*K+Z*c*K     # a outward, b forward
    rz=(0,0,s*turn)
    ball('Face',q,(.65,.56,.62),fur,28,rz)
    ball('Brow',at(0,.27,.24),(.49,.3,.26),fur,20,rz)
    for t in sides:
        ball('Eye patch',at(t*.215,.4,.1),(.235,.135,.225),bloom,14,rz)
        ball('Muzzle',at(t*.115,.49,-.2),(.205,.2,.17),cream,16,rz)
        ball('Cheek',at(t*.33,.3,-.17),(.2,.21,.19),bloom,14,rz)
        for k in range(3): ball('Whisker spot',at(t*(.13+.05*k),.645-.02*k,-.17-.035*k),(.013,.013,.013),dusk,6)
        for k in range(2):
            cord('Whisker',[at(t*.2,.6,-.19-.05*k),at(t*.42,.56,-.17-.07*k),at(t*.6,.42,-.12-.1*k)],(.009,.008,.003),claw,8,5)
        cord('Brow mark',[at(t*.09,.5,.37),at(t*.2,.47,.43),at(t*.36,.36,.33)],(.012,.034,.012),ring_,9,7)
        cord('Tear mark',[at(t*.1,.56,.02),at(t*.17,.6,-.08),at(t*.2,.56,-.2)],(.012,.022,.008),ring_,8,6)
    eyes=[at(t*.205,.455,.11) for t in sides]
    for p in eyes: eye(p,.192,pearl,iris,ink,spark,s*.1,18)
    ball('Chin',at(0,.45,-.32),(.175,.15,.12),cream,16,rz)
    ball('Nose',at(0,.655,-.085),(.112,.066,.074),nosec,14,rz)
    ball('Nose shine',at(-.02,.705,-.065),(.02,.01,.012),spark,6)
    cord('Nose line',[at(0,.67,-.14),at(0,.67,-.24)],.012,nosec,4,5)
    for t in sides: cord('Mouth',[at(0,.665,-.24),at(t*.09,.65,-.285),at(t*.19,.58,-.23)],(.013,.016,.007),nosec,8,6)
    rosette(at(0,.44,.4),.055,n+Z*.8)
    rosette(at(.42,.22,.24),.055,n+e*s*.9+Z*.4)
    rosette(at(.47,.18,.04),.045,n+e*s*1.1)
    # Outer ears only. A second pair would make two cats of them.
    base=V((s*.84,.04,2.45))
    j=joint('ear_'+('l' if s<0 else 'r'),tuple(base),head)
    action(j,(5,(0,s*9,0)),(13,(0,-s*20,0)),(16,(0,-s*12,0)),(19,(0,-s*15,0)))
    ball('Ear',base+V((s*.06,0,.08)),(.23,.12,.24),dusk,20)
    ball('Inner ear',base+V((s*.055,-.075,.08)),(.15,.07,.165),ear_,16)
    # Lids at half height, so rest reads as patience.
    for i,p in enumerate(eyes):
        k=joint('lid_'+('l' if s<0 else 'r')+str(i),tuple(p),head)
        action(k,(5,(8,0,0)),(13,(-34,0,0)),(16,(-26,0,0)),(19,(-29,0,0)))
        N,rows=14,[]
        for a_ in range(8):
            a=radians(36)+radians(152)*a_/7
            for b_ in range(N+1):
                b=pi*(b_/N-.5)
                v=V((sin(b)*1.1,-cos(b)*cos(a)*.97,cos(b)*sin(a)*1.16))*.192
                rows.append(p+X*v.x-F*v.y+U*v.z)
        faces=m.panels(N+1,8,False)
        a,b,c=(rows[g] for g in faces[len(faces)//2][:3])
        if (b-a).cross(c-a).dot(a-p)<0: faces=[tuple(reversed(g)) for g in faces]
        mesh('Eyelid',rows,faces,dusk,smooth=True)
        sweep('Lash line',rows[:N+1],.013,ring_,6)
    select(head)
# The crest joins them: three equal tufts over a pearl.
for k in range(4):
    p=V((0,-.36+.12*k,2.33+.07*k-.012*k*k))
    plume('Crest tuft',[p-Z*.08,p+V((0,-.03,.05)),p+V((0,.05,.13))],[.13,.11,.01],.8,dusk,8,9)
rosette((0,-.41,2.16),.07,(0,-1,.5))
save()
