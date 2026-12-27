# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Twelve cut-glass instruments for the Bridge Between Two Universes."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path[:0]=[str(Path(__file__).resolve().parents[1]),str(Path(__file__).resolve().parents[1]/'W19')]
from crystal import *
assert room=='W23'
fleece=glass('cinnamon fleece','ef9a72','bd6147','86393a',.06)
# Sid is the same caterpillar as on the W18 ladder: jade body, blue eyes, amber
# feeler tips and gold feet. He wears the conductor's cap for this trip.
jade=glass('Sid jade','9be88f','39b27a','1c6f52')
cobalt=col('Sid blue','3a57b0',.1)


def drum(name,p,axis,r0,r1,h,tones,n=10,bias=0):
    """Cut drum centred on p."""
    p=V(p)
    d,s,q=around(axis)
    vs=[p+d*k*h/2+r*(s*cos((i+.5)*tau/n)+q*sin((i+.5)*tau/n)) for k,r in ((-1,r0),(1,r1)) for i in range(n)]
    cut(name,vs,[tuple(range(n)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],tones,bias)


prop('friendship-bridge','Two crystal spans reach out from opposite banks and stop at matching half pivots. The gap stays open. Only the room can join it.')
for s,t in ((-1,tide),(1,orchid)):
    for j in range(6):
        x0,x1=2.36-.21*j,2.36-.21*(j+1)
        z0,z1=[.8+.14*sin((2.36-x)/1.26*pi/2) for x in (x0,x1)]
        vs=[(s*x,y,z) for x,z in ((x0,z0),(x1,z1)) for y,k in ((-.36,0),(1.0,0))]
        low=[(s*x,y,z-.12+.03*j/5) for x,z in ((x0,z0),(x1,z1)) for y in (-.3,.94)]
        a,b,c_,d_=vs
        e,f,g,h=low
        facets('Crystal span',[(t[j%2],[[a,b,d_,c_]]),(t[2],[[a,c_,g,e],[b,f,h,d_],[e,g,h,f]]),(t[1],[[a,e,f,b],[c_,d_,h,g]])])
    for y in (-.36,1.0):
        pts=[(s*(2.36-.21*j),y,.812+.14*sin(j/6*pi/2)) for j in range(7)]
        sweep('Span rail',pts,.036,gold,6)
        for j in (0,3,6): bead(V(pts[j])+Z*.06,.055,firefly)
    for y in (-.1,.74):
        arc('Half pivot',(s*1.04,y,.86),.13,.04,gold,pi/2 if s>0 else -pi/2,3*pi/2 if s>0 else pi/2,X,Z,8)
    for x,y,z in ((2.2,-.3,.0),(1.72,-.3,.12),(1.2,-.3,.2)): shard('Span drop',(s*x,y,.78),(s*x,y,z),.085,t if x!=1.72 else sapphire,6,.45,.12)
    for j in range(3): shard('Deck lamp',(s*(2.18-.42*j),.86,.8+.06*j),(s*(2.18-.42*j),.86,1.065),.06,quartz if s<0 else tide,5,.6,.3)

prop('dns64-glassworks','Four equal drum molds sit empty on their spindles under one long clear sleeve marked /96. No octet or digit is shown.')
block('Glassworks bed',(0,.05,.05),(1.66,.96,.1),enamel,.016)
block('Bed lip',(0,-.42,.11),(1.68,.07,.04),gold,.008)
for s in sides: beam('Sleeve post',(s*.76,.1,.1),(s*.76,.1,1.06),.09,.12,verdigris,.012)
for i in range(4):
    x=(i-1.5)*.37
    drum('Octet mold',(x,-.06,.48),Z,.17,.17,.46,amberglass,8)
    for z in (.24,.72): barrel('Mold band',(x,-.06,z),.185,.05,gold,n=12)
    block('Mold window rim',(x,-.225,.48),(.21,.04,.33),quay,.008)
    block('Empty mold window',(x,-.248,.48),(.15,.016,.26),midnight)
    line('Mold spindle',(x,-.06,.74),(x,-.06,.92),.03,gold,7)
drum('Prefix sleeve',(0,.0,1.11),X,.215,.215,1.6,tide,8,.05)
for x in (-.79,.79): barrel('Sleeve cap',(x,.0,1.11),.24,.07,gold,X,14)
tag('/96',0,-.2,1.11,.22)
for s in sides: glint(s*.52,-.205,1.11,.24,.3)
bead((0,.05,1.33),.05,firefly)

prop('native-answer-well','A lit well has a lift bucket above it and a separate chute at its side. The bucket hangs still and carries no name.')
n=14
vs=[(r*cos((i+.5)*tau/n),.03+.66*r*sin((i+.5)*tau/n),z) for r,z in ((.86,0),(1.0,.52)) for i in range(n)]
cut('Well wall',vs,[tuple(range(n)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],sapphire,.05)
sweep('Well coping',[(.96*cos((i+.5)*tau/n),.03+.63*sin((i+.5)*tau/n),.55) for i in range(n)],.075,moon[1],7,True)
sweep('Coping binding',[(1.02*cos((i+.5)*tau/n),.03+.67*sin((i+.5)*tau/n),.5) for i in range(n)],.022,gold,5,True)
oval('Well shaft',0,.03,.545,.88,.57,.02,midnight,22)
oval('Well light',0,.03,.56,.7,.44,.02,tide[2],20)
oval('Well heart',0,.03,.575,.48,.29,.02,tideglow,18)
for i in range(7):
    a=pi+(i+.5)*pi/7
    p=V((.94*cos(a),.03+.62*sin(a),.25))
    shard('Well lamp',p-Z*.13,p+Z*.13,.045,tide,5,.6,.3)
for s in sides:
    point('Well post',(s*.74,.1,.5),(s*.74,.1,2.0),.09,amethyst,6,.93,1)
    barrel('Post cuff',(s*.74,.1,1.66),.11,.07,gold,n=10)
barrel('Well windlass',(0,.1,1.76),.085,1.7,quay,X,10)
sweep('Windlass crank',[(-.86,.1,1.76),(-.97,.1,1.76),(-.97,.0,1.6),(-1.05,.0,1.6)],.032,gold,6)
for i in range(5): barrel('Rope turn',((i-2)*.06,.1,1.76),.105,.05,cord,X,10)
line('Lift rope',(0,.0,1.7),(0,.0,1.38),.022,cord,6)
arc('Bucket bail',(0,.0,1.18),.22,.022,gold,0,pi,X,Z,10)
drum('Lift bucket',(0,.0,1.03),Z,.19,.27,.34,amberglass,9)
for z,r in ((.92,.225),(1.18,.275)): barrel('Bucket hoop',(0,.0,z),r,.045,gold,n=14)
sweep('Bypass chute',[(.62,-.3,.72),(.84,-.46,.6),(.98,-.58,.36),(1.0,-.64,.12)],[.1,.095,.085,.075],verdigris,8)
sweep('Chute light',[(.6,-.35,.8),(.82,-.53,.67),(.95,-.655,.42)],.024,tideglow,5)
barrel('Chute lip',(1.0,-.64,.1),.1,.06,gold,n=12)

prop('prefix-specimen-jar','A narrow sealed ampoule hangs above a capped pipe and touches nothing. Its specimen plate reads 64:ff9b.')
dais(.76,.5,.12,sapphire)
for s in sides:
    point('Specimen post',(s*.62,.16,.1),(s*.62,.16,1.6),.085,amethyst,6,.93,1)
beam('Specimen bar',(-.68,.16,1.6),(.68,.16,1.6),.08,.08,quay,.01)
line('Specimen cord',(0,.1,1.6),(0,.02,1.42),.02,cord,6)
vs=[]
n=9
prof=((.54,.02),(.66,.15),(1.14,.17),(1.27,.08),(1.36,.075))
for z,r in prof: vs+=[(r*cos((i+.5)*tau/n),r*sin((i+.5)*tau/n),z) for i in range(n)]
cut('Sealed ampoule',vs,[tuple(range(n)),tuple(range(4*n,5*n))]+[(i+m*n,(i+1)%n+m*n,(i+1)%n+m*n+n,i+m*n+n) for m in range(4) for i in range(n)],tide)
barrel('Ampoule seal',(0,0,1.38),.105,.12,coralsilk,n=10)
barrel('Seal ring',(0,0,1.31),.11,.035,gold,n=10)
shard('Specimen crystal',(0,-.15,.74),(0,-.15,1.1),.055,quartz,5,.6,.3)
for s in sides: line('Hanging stay',(s*.58,.14,1.25),(s*.15,.0,1.1),.014,gold,5)
line('Capped pipe',(-.62,.2,.28),(.62,.2,.28),.09,verdigris,10)
for s in sides: barrel('Pipe cap',(s*.64,.2,.28),.12,.07,gold,X,12)
q=plaque(0,-.44,.3,1.3,.32,midnight,gold,.06)
word('64:ff9b',0,q,.3,.23,milk,.075,.72)

prop('binding-hourwheel','Twelve outer sockets match twelve inner ones on a slow wheel. Every pair is alike and none is lit.')
dais(.86,.46,.14,sapphire)
for s in sides: beam('Wheel stay',(s*.5,.26,.12),(s*.12,.2,.9),.09,.09,verdigris,.012)
c=V((0,.06,.95))
ring('Hour rim',c,.75,.05,gold,30)
ring('Inner rim',c,.42,.036,quay,24)
disk('Hour field',c+Y*.05,.73,midnight,.04,30)
for i in range(12):
    a=(i+.5)*tau/12
    v=X*cos(a)+Z*sin(a)
    line('Tuple spoke',c+v*.2-Y*.02,c+v*.7-Y*.02,.017,quay,5)
    p,q=c+v*.655-Y*.05,c+v*.41-Y*.05
    brilliant('Outer socket',p.x,p.y,p.z,.095,tide,6,.07)
    brilliant('Inner socket',q.x,q.y,q.z,.075,orchid,6,.06)
brilliant('Hour heart',c.x,c.y-.04,c.z,.2,amberglass,8,.1)
star('Hour star',0,c.y-.15,c.z,.08,velvet,6)
for i in range(4):
    a=i*tau/4
    shard('Wheel fin',c+V((.74*cos(a),0,.74*sin(a))),c+V((.83*cos(a),0,.83*sin(a)*.95)),.07,moon,5,.5,.3) if i!=3 else None

prop('uninvited-return-lock','A hinged glass valve rests shut in its ring. The keyway on the outer side is empty.')
dais(.47,.4,.12,sapphire,n=10)
block('Lock body',(0,.1,.5),(.86,.44,.76),enamel,.04)
c=V((0,-.14,.66))
drum('Valve ring',c+Y*.03,Y,.44,.44,.16,moon,14,.05)
disk('Valve seat',c-Y*.05,.37,midnight,.04,20)
brilliant('Hinged flap',c.x,c.y-.08,c.z,.32,sapphire,10,.07,.66)
barrel('Flap hinge',c+V((0,-.09,.36)),.06,.42,gold,X,10)
for s in sides: ball('Hinge cap',c+V((s*.23,-.09,.36)),.066,gold,7)
disk('Keyway rim',(0,-.31,.63),.115,gold,.03,14)
disk('Empty keyway',(0,-.335,.665),.06,midnight,.02,12)
board('Keyway slot',[(-.028,.65),(.028,.65),(.045,.55),(-.045,.55)],-.335,.02,midnight)
arc('Lock shackle',(0,.12,.9),.3,.06,quay,0,pi,X,Z,14,.34)

prop('dual-stack-skylift','Two separate cables run up from one landing. An open cradle waits between them. The clear cab belongs to the room and appears with the native comparison.')
n=14
for k,(r,z,h,t) in enumerate(((.8,.0,.12,sapphire),(.62,.12,.1,amethyst))):
    vs=[(q*r*cos((i+.5)*tau/n),.62*q*r*sin((i+.5)*tau/n),z+w) for q,w in ((.92,0),(1,h)) for i in range(n)]
    cut('Landing step',vs,[tuple(range(n)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],t,.05)
    sweep('Landing lip',[(r*cos((i+.5)*tau/n),.62*r*sin((i+.5)*tau/n),z+h) for i in range(n)],.024,gold,5,True)
oval('Landing glass',0,0,.235,.46,.28,.02,tide[1],16)
for s in sides:
    point('Lift tower',(s*.82,.12,.0),(s*.82,.12,1.86),.12,amethyst if s<0 else sapphire,6,.94,1.05)
    for z in (.5,1.3): barrel('Tower cuff',(s*.82,.12,z),.135,.06,gold,n=10)
    disk('Lift sheave',(s*.82,-.02,1.72),.16,quay,.07,14)
    ring('Sheave rim',(s*.82,-.06,1.72),.16,.028,gold,14)
    brilliant('Sheave heart',s*.82,-.08,1.72,.075,tide if s<0 else orchid,6,.04)
    sweep('Independent cable',[(s*.7,-.04,.24),(s*.68,-.04,1.6),(s*.72,.0,1.95),(s*.8,.3,2.35)],.028,tide[0] if s<0 else orchid[0],6)
    for k in range(3): ball('Cable bead',(s*.685,-.05,.62+.4*k),.05,tide[1] if s<0 else orchid[1],7)
arc('Open cradle',(0,.0,.3),.6,.034,gold,0,tau,X,Y,24,.36)
for s in sides: line('Cradle arm',(s*.6,0,.3),(s*.7,-.03,.42),.03,gold,6)

prop('phoenix-crystal-crest','Three hooked gold blades rise between two facing cut-glass plates that read 23 and 24. No port or packet is shown.')
dais(.5,.33,.12,sapphire,n=10)
for s,t in ((-1,tide),(1,orchid)):
    x=s*.33
    o=[(x-.27,.3),(x,.14),(x+.27,.3),(x+.27,.74),(x,.92),(x-.27,.74)]
    vs=[(u,.08,v) for u,v in o]+[(u,-.06,v) for u,v in o]+[(x+(u-x)*.76,-.14,.53+(v-.53)*.78) for u,v in o]
    cut('Prefix facet',vs,[tuple(range(6)),tuple(range(12,18))]+[(k+m,(k+1)%6+m,(k+1)%6+m+6,k+m+6) for m in (0,6) for k in range(6)],t,.05)
    board('Facet bed',[(x+(u-x)*.7,.53+(v-.53)*.66) for u,v in o],-.145,.02,midnight)
    word('23' if s<0 else '24',x,-.165,.53,.225,firefly,.085)
for i in (-1,0,1):
    pts=[(.0+i*.05,.12,.7),(i*.24,.12,1.08),(i*.36,.06,1.36+.1*(i==0)),(i*.45,-.08,1.44+.1*(i==0)),(i*.5+.0,-.2,1.3+.1*(i==0))]
    sweep('Hooked blade',pts,[.05,.085,.075,.05,.008],gold,8)
    sweep('Blade edge',[V(p)-Y*.075 for p in pts[1:4]],[.012,.02,.008],firefly,5)
ball('Crest heart',(0,.0,.96),(.1,.08,.1),coralsilk,9)

prop('segment-procession','Sid leads five interlocking glass cells along one etched track. The cells are alike and unnumbered. The arrows on the track all point the way he travels.')
track=[]
for i in range(21):
    t=i/20
    track.append(V((-1.78+3.45*t,-.2+.12*sin(t*5),.14)))
board('Procession bank',[(-1.88,-.62),(1.88,-.62),(1.92,.3),(1.6,.62),(-1.6,.62),(-1.92,.3)],.05,.1,sapphire[2],.02,'Z')
board('Procession glass',[(-1.8,-.55),(1.8,-.55),(1.83,.27),(1.54,.55),(-1.54,.55),(-1.83,.27)],.11,.02,sapphire[1],0,'Z')
for q in sides: sweep('Etched track',[p+Y*q*.17 for p in track],.022,gold,5)
for i in range(6):
    x=-1.52+.58*i
    p=V((x,-.48,.125))
    for q in sides: line('Track arrow',p+V((-.09,q*.05,0)),p,.018,tideglow,4)
cells=[V((-1.36+.58*i,.0,.62+.12*sin(i*1.7+.5))) for i in range(5)]
for i,p in enumerate(cells):
    drum('Segment cell',p,X,.36,.36,.36,jade,9,.05)
    for s in sides: barrel('Cell collar',p+X*s*.19,.375,.05,gold,X,18)
    if i<4: barrel('Cell joint',(p+cells[i+1])/2,.2,.26,jade[2],cells[i+1]-p,9)
    brilliant('Cell window',p.x,p.y-.36,p.z+.02,.13,moon,8,.05)
    for s in (-1,1):
        sweep('Segment foot',[p+V((s*.1,-.2,-.28)),p+V((s*.12,-.27,-.4+.0)),V((p.x+s*.14,-.3,.15))],[.05,.045,.035],jade[2],6)
        ball('Sid foot',(p.x+s*.14,-.32,.17),(.075,.085,.055),gold,8)
head=V((1.26,-.1,1.42))
sweep('Sid neck',[cells[4]+V((.02,0,.1)),V((1.14,-.02,1.0)),head-Z*.2],[.3,.28,.3],jade[1],10)
for z in (.92,1.1): barrel('Neck ring',(1.09+.1*(z-.9),-.02,z),.3,.045,gold,(.15,0,1),16)
ball('Sid head',head,(.5,.42,.46),jade[1],18)
ball('Sid muzzle',head+V((0,-.24,-.13)),(.33,.24,.22),jade[0],14)
for s in sides:
    eye(head+V((s*.2,-.33,.1)),.145,cobalt)
    sweep('Sid feeler',[head+V((s*.34,-.02,.3)),head+V((s*.5,-.04,.5)),head+V((s*.58,-.06,.62))],.026,enamel,6)
    ball('Feeler tip',head+V((s*.59,-.06,.64)),.075,firefly,9)
    ball('Sid cheek',head+V((s*.34,-.3,-.12)),(.07,.04,.05),coralsilk,8)
smile(head+V((0,-.475,-.13)),.13)
drum('Conductor cap',head+V((0,.02,.52)),Z,.36,.44,.26,sapphire,10)
barrel('Cap band',head+V((0,.02,.4)),.38,.07,gold,n=18)
oval('Cap peak',head.x,head.y-.24,head.z+.37,.34,.2,.045,enamel,16)
star('Cap star',head.x,head.y-.4,head.z+.55,.09,firefly)

prop('mammoth-parcel-arch','Max’s woolly head stands between two quartz tusks that bracket a split platform. The two halves of the platform match. No size or fragment is shown.')
for s in sides:
    vs=[(s*x,y,z) for z,k in ((0,.94),(.2,1)) for x,y in ((.06,-.74*k),(1.42*k,-.74*k),(1.42*k,.6*k),(.06,.6*k))]
    cut('Cargo platform',vs,[(0,1,2,3),(4,5,6,7)]+[(k,(k+1)%4,(k+1)%4+4,k+4) for k in range(4)],sapphire,.08)
    for j in range(3): block('Cargo tread',(s*(.3+.44*j),-.07,.215),(.38,1.2,.03),(tide[0],tide[1],tide[0])[j],.006)
    line('Platform lip',(s*.06,-.73,.2),(s*1.4,-.73,.2),.03,gold,6)
c=V((0,.14,1.6))
ball('Max crown',c,(.82,.56,.78),fleece[1],20)
ball('Max brow',c+V((0,-.2,.38)),(.62,.42,.4),fleece[1],16)
ball('Max muzzle',c+V((0,-.36,-.26)),(.42,.3,.34),fleece[0],14)
for s in sides:
    ball('Max ear',c+V((s*.92,.08,.0)),(.4,.18,.56),fleece[2],14)
    ball('Max inner ear',c+V((s*.94,-.08,-.02)),(.28,.08,.42),quartz[2],12)
    eye(c+V((s*.36,-.5,.1)),.165,amberglass[2])
    ball('Max cheek',c+V((s*.52,-.48,-.2)),(.09,.05,.06),coralsilk,8)
    pts=[(s*.36,-.42,1.3),(s*.62,-.6,.96),(s*.98,-.68,.72),(s*1.28,-.68,.8),(s*1.42,-.64,1.12)]
    for i,(a,b,r) in enumerate(zip(pts,pts[1:],(.15,.14,.115,.08))): shard('Quartz tusk',V(a)-(V(b)-V(a))*.18,V(b)+(V(b)-V(a))*(.18 if i<3 else 0),r,moon,6,.72,.2)
    barrel('Tusk cuff',(s*.45,-.49,1.2),.17,.08,gold,V((s*.26,-.18,-.34)),12)
trunk=[(0,-.6,1.42),(0,-.7,1.1),(.02,-.71,.78),(-.04,-.69,.52),(-.2,-.66,.4),(-.34,-.66,.5)]
sweep('Max trunk',trunk,[.2,.17,.145,.125,.11,.1],fleece[1],11)
for p,r in ((trunk[1],.178),(trunk[2],.152),(trunk[3],.132)): barrel('Trunk ring',p,r,.035,fleece[2],Z,12)
for j in range(7):
    x=(j-3)*.2
    sweep('Woolly fringe',[c+V((x*.8,-.24,.78-.02*abs(j-3))),c+V((x,-.52,.66-.03*abs(j-3))),c+V((x*1.1,-.6,.42-.02*(j%2)))],[.13,.12,.03],fleece[j%2],8)
for s in sides:
    for j in range(3): sweep('Woolly side',[c+V((s*(.62+.05*j),-.2+.14*j,.2-.1*j)),c+V((s*(.72+.04*j),-.26+.14*j,-.2-.1*j)),c+V((s*(.62+.04*j),-.24+.14*j,-.6-.08*j))],[.12,.13,.02],fleece[(j+1)%2],7)

prop('tailors-caliper','Two ivory needles open over a narrow roll of cloth. The scale between them has plain ticks and no number.')
dais(.98,.52,.14,sapphire)
top=V((0,.0,1.78))
for s in sides:
    shard('Ivory needle',top+V((s*.02,0,.02)),(s*.78,-.02,.44),.085,moon,6,.4,.08)
    line('Needle tip',(s*.755,-.02,.48),(s*.84,-.02,.28),.04,gold,7,.008)
    ball('Needle collar',(s*.752,-.02,.49),.062,gold,8)
disk('Caliper pivot',top+V((0,-.04,.0)),.16,quay,.1,16)
brilliant('Pivot stone',0,-.11,top.z,.11,amberglass)
arc('Caliper scale',(0,.05,.98),.42,.03,gold,.25,pi-.25,X,Z,14,.2)
for i in range(7):
    a=.35+(pi-.7)*i/6
    line('Plain tick',(.42*cos(a),.0,.98+.2*sin(a)),(.42*cos(a),.0,.88+.2*sin(a)),.012,gleam,4)
barrel('Fabric roll',(0,.0,.36),.17,1.16,orchid[1],X,14)
for s in sides: barrel('Roll cap',(s*.6,.0,.36),.2,.06,gold,X,14)
for i in range(6): line('Fabric rib',((i-2.5)*.18,-.172,.36),((i-2.5)*.18,-.12,.485),.012,orchid[0],4)
silk('Moving cloth',lambda u,v:V((-.5+1.0*u,-.16-.24*v+.02*sin(u*9),.36-.17*sin(min(1,v*1.4)*pi/2))),8,5,orchid[0])
hem('Cloth hem',lambda t:V((-.5+1.0*t,-.4+.02*sin(t*9),.195)),gold,.018,10)

prop('two-way-size-ferry','A level beam holds two hoops. One is wide and low, the other narrow and tall. Neither side is raised.')
dais(.46,.36,.1,sapphire,n=10)
point('Balance post',(0,.06,.08),(0,.06,.74),.11,amethyst,6,.9,1.1)
line('Balance beam',(-.48,.0,.62),(.48,.0,.62),.042,gold,8)
brilliant('Balance heart',0,-.06,.62,.1,amberglass,8,.05)
for s,rx,rz,t in ((-1,.22,.17,tide),(1,.15,.265,orchid)):
    x=s*.285
    z=.66+rz+.03
    arc('Clearance hoop',(x,.0,z),rx,.04,t[1],0,tau,X,Z,20,rz)
    arc('Hoop light',(x,-.035,z),rx,.014,t[0],0,tau,X,Z,20,rz)
    shard('Hoop drop',(s*.42,.0,.6),(s*.42,.0,.3),.06,t,6,.4,.1)
save()
