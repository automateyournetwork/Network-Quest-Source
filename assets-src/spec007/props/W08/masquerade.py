# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Twelve ballroom mechanisms for the Prince, the lost masks and the walk home."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from workshop import *
assert room=='W08'

plum=col('Opera plum','5a1848')
iris=col('Iris silk','8a57a0',.1)
pearl=col('Pearl card','fff6e0',0,.22)
blond=col('Blond oak','f0b87a')
cedar=col('Cloakroom cedar','b5613a')
walnut=col('Stage walnut','6a3328')
blush=col('Blush silk','ef9c8a',.05)


def domino(x,y,z,w,m,trim=gold):
    """A paired eye mask with real recessed openings and a raised brow."""
    pts=[(-1,.12),(-.72,.42),(-.2,.3),(0,.2),(.2,.3),(.72,.42),(1,.12),(.72,-.36),(.24,-.32),(0,-.1),(-.24,-.32),(-.72,-.36)]
    board('Domino mask',[(x+a*w,z+b*w) for a,b in pts],y,.05,m,.006)
    for s in sides:
        ball('Mask eye',(x+s*.46*w,y-.028,z+.02*w),(.23*w,.012,.13*w),ink,10)
        arc('Mask rim',(x+s*.46*w,y-.034,z+.02*w),.24*w,.02*w+.004,trim,u=X,v=Z,n=12,h=.14*w)


def oval(name,z,r,h,m,k,n=28,end=None):
    barrel(name,(0,0,z),r,h,m,n=n,end=end).scale.y=k


prop('separated-ballroom','Two pleated estates slide apart on brass rails. A narrow third house stands between them with its own colour.')
block('Theatre apron',(0,.0,.09),(4.44,1.46,.18),plum,.03)
for y in (-.62,-.36): line('Estate rail',(-2.18,y,.2),(2.18,y,.2),.024,gold,8)
for i in range(11): star('Apron star',-2.0+i*.4,-.742,.09,.055,gold)
# The middle estate is fixed and revealed when the wings part.
block('Middle house',(0,.36,.92),(.74,.5,1.48),jade,.02)
board('Middle roof',[(-.48,1.64),(.48,1.64),(0,2.2)],.34,.56,teal,.014)
ball('Middle finial',(0,.3,2.22),.055,gold,10)
for z in (.55,.95,1.32):
    for s in sides: block('Middle light',(s*.18,.1,z),(.16,.03,.22),fire,.004)
block('Middle door',(0,.095,.38),(.2,.04,.4),ink,.01)
for z in (.76,1.16): line('Middle course',(-.36,.1,z),(.36,.1,z),.02,glint,6)
for s in sides:
    with joint('estate_'+('east' if s>0 else 'west'),(s*.94,-.2,.2),'unfolded','across',s*.663):
        wall=blush if s<0 else iris
        roof=ruby if s<0 else teal
        for j in range(6):
            x=(j-2.5)*.2
            block('Pleated wall',(x,.05*(1 if j%2 else -1),.62),(.225,.05,1.24),wall if j%2 else pearl,.004,(0,0,(.46 if j%2 else -.46)))
        for j in (0,2,3,5):
            for z in (.45,.86):
                block('Estate window',((j-2.5)*.2,-.1,z),(.1,.05,.22),amber,.006)
        block('Estate cornice',(0,0,1.27),(1.27,.36,.07),gold,.012)
        block('Estate sill',(0,-.02,.05),(1.27,.38,.09),walnut,.012)
        board('Estate roof',[(-.63,1.3),(.63,1.3),(.42,1.72),(-.42,1.72)],0,.3,roof,.012)
        for q in sides:
            barrel('Estate turret',(q*.48,-.04,1.5),.11,.44,pearl,n=8)
            barrel('Turret cap',(q*.48,-.04,1.86),.15,.3,roof,n=8,end=.012)
        disk('Estate shield',(0,-.19,1.5),.16,ink,.05,16)
        ring('Shield rim',(0,-.22,1.5),.15,.02,gold,16)
        for k in range(1 if s<0 else 2): line('Estate stroke',((k-(0 if s<0 else .5))*.09,-.235,1.42),((k-(0 if s<0 else .5))*.09,-.235,1.58),.02,paper,6)
        for q in sides: disk('Rail wheel',(q*.42,-.19,.05),.065,gold,.05,12)

prop('domino-mask-cutter','A hinged jaw drops a two-eyed die through an invitation. The cut window lies below its matching punch.')
block('Cutter bed',(0,.02,.07),(1.12,.7,.14),iron,.024)
block('Cutter mat',(0,-.05,.155),(.98,.5,.03),ruby,.01)
block('Invitation',(.05,-.1,.19),(.86,.4,.03),pearl,.004,(.0,0,.06))
for s in sides: ball('Cut window',(.05+s*.12,-.12,.207),(.09,.06,.008),ink,10)
for i in range(4): block('Mask field',(-.3,-.24+.08*i,.21),(.1,.045,.012),jade if i<3 else paper)
for s in sides:
    beam('Cutter cheek',(s*.36,.25,.1),(s*.36,.19,.92),.1,.18,brass,.014)
    disk('Hinge cap',(s*.36,.09,.9),.1,gold,.07,14)
line('Jaw hinge',(-.42,.2,.9),(.42,.2,.9),.06,steel,12)
beam('Upper jaw',(0,.22,.92),(0,-.2,.76),.46,.13,teal,.02)
line('Die stem',(0,-.13,.72),(0,-.13,.52),.07,steel,10)
domino(0,-.18,.5,.29,gold,glint)
beam('Cutter lever',(0,.14,.96),(-.24,-.2,1.24),.08,.07,copper,.012)
line('Lever grip',(-.42,-.22,1.25),(-.06,-.22,1.25),.07,red,12)
for s in sides: line('Return spring',(s*.18,-.02,.24),(s*.18,-.0,.74),.022,steel,6)
for i in range(3): ball('Mask clipping',(.42,-.25+.05*i,.18),(.05,.03,.014),pearl,8)

prop('summary-fan','Real pleats hide a bead inside every fold. One broad ribbon ties across the front.')
barrel('Fan stand',(0,.04,.05),.44,.1,walnut,n=18)
barrel('Fan stand rim',(0,.04,.1),.42,.03,gold,n=18)
line('Fan stem',(0,.06,.1),(0,.06,.44),.06,brass,10)
hub=V((0,.0,.46))
count=20
def pleat(k,r):
    a=.3+k*(pi-.6)/count
    return hub+V((r*.53*cos(a),-.06 if k%2 else .06,r*sin(a)))
for k in range(count):
    mesh('Fan pleat',[pleat(k,.32),pleat(k,1.42),pleat(k+1,1.42),pleat(k+1,.32)],[(0,1,2,3)],(plum,blush,pearl,blush)[k%4])
    if k%2==0: ball('Hidden edge bead',pleat(k,1.3)+V((0,-.035,0)),.032,jade if k%4 else gold,8)
for k in range(count):
    line('Fan lace',pleat(k,1.44),pleat(k+1,1.44),.02,gold,5)
for r,m in ((.86,teal),(.95,teal)):
    sweep('Summary ribbon',[pleat(k,r)+V((0,-.09-pleat(k,r).y,0)) for k in range(0,count+1,2)],.05,m,6)
for k in (0,count): beam('Fan guard',hub,pleat(k,1.42),.07,.08,walnut,.01)
disk('Fan rivet',hub-Y*.08,.15,gold,.12,18)
star('Fan seal',0,-.155,.46,.11,ink)
disk('Ribbon seal',(0,-.13,1.365),.11,red,.05,14)

prop('middle-lords-roulette','The brass wheel is split down its middle. The same pocket and the same token appear on each half.')
c=V((0,-.02,1.16))
block('Roulette foot',(0,.14,.05),(2.3,.98,.1),walnut,.024)
for s in sides:
    beam('Roulette leg',(s*.86,.3,.1),(s*.42,.22,.92),.14,.14,oak,.018)
    beam('Roulette leg',(s*.86,-.12,.1),(s*.64,.12,.62),.08,.08,brass)
for s in sides:
    o=c+X*s*.09
    span=[o+(X*s*cos(a)+U*sin(a))*1.0 for a in [-pi/2+k*pi/16 for k in range(17)]]
    mesh('Split wheel',[p-F*.07 for p in span]+[p+F*.07 for p in span],
         [tuple(range(17)) if s<0 else tuple(reversed(range(17))),tuple(range(33,16,-1)) if s<0 else tuple(range(17,34))]+
         [(k,k+1,k+18,k+17) if s>0 else (k+17,k+18,k+1,k) for k in range(16)]+[(16,0,17,33) if s>0 else (33,17,0,16)],plum)
    sweep('Split rim',[p+F*.08 for p in span],.062,gold,8)
    line('Split edge',span[0]+F*.08,span[-1]+F*.08,.04,brass,8)
    for k in range(1,8):
        a=-pi/2+k*pi/8
        v=X*s*cos(a)+U*sin(a)
        line('Wheel fret',o+v*.5+F*.09,o+v*.95+F*.09,.02,gold,6)
        a+=pi/16
        v=X*s*cos(a)+U*sin(a)
        if k!=4 and k<7: ball('Wheel inlay',o+v*.78+F*.09,.07,ruby if k%2 else teal,8)
    q=o+X*s*.66+F*.1
    barrel('Twin pocket',q,.2,.06,ink,F,18)
    arc('Twin pocket rim',q+F*.03,.2,.028,glint,u=X,v=U,n=18)
    for j in sides: line('Twin fold',q+F*.045-X*.09+U*j*.05,q+F*.045+X*.09+U*j*.05,.02,paper,6)
    barrel('Half hub',o+X*s*.17+F*.1,.15,.09,brass,F,14)
barrel('Undecided ball',c+F*.2+U*.18,.085,.1,pearl,F,14)
ball('Undecided ball',c+F*.24+U*.18,.1,pearl,12)
board('Roulette pointer',[(-.11,2.2),(.11,2.2),(0,1.98)],-.26,.05,red,.008)
beam('Pointer arm',(0,.24,2.1),(0,-.24,2.13),.08,.06,brass)
line('Pointer mast',(0,.24,.1),(0,.24,2.1),.05,iron,8)

prop('multicast-invitation-horn','A swan neck aims at five small listeners. Three wear the group star, two have none.')
barrel('Horn foot',(.52,.18,.07),.56,.14,walnut,n=20)
barrel('Horn foot rim',(.52,.18,.14),.54,.035,gold,n=20)
neck=[V(p) for p in ((.52,.26,.12),(.55,.3,.62),(.86,.32,1.1),(1.0,.3,1.72),(.8,.24,2.22),(.38,.12,2.36),(.06,-.06,2.18))]
sweep('Swan neck',neck,[.07,.08,.09,.105,.125,.15,.19],gold,14)
for p,r in ((neck[1],.12),(neck[3],.145),(neck[4],.165)): ball('Neck collar',p,(r,r,.06),copper,12)
d=(V((-.6,-.34,1.7))-neck[-1]).normalized()
barrel('Bell flare',neck[-1]+d*.2,.19,.42,gold,d,22,.42)
barrel('Bell mouth',neck[-1]+d*.45,.42,.1,brass,d,22,.54)
barrel('Bell velvet',neck[-1]+d*.505,.47,.012,plum,d,22)
barrel('Bell throat',neck[-1]+d*.515,.2,.012,ink,d,18)
for i in range(3):
    line('Horn valve',(.36+i*.14,.16,.74),(.36+i*.14,.16,1.16),.045,steel,10)
    ball('Valve pearl',(.36+i*.14,.16,1.2),(.06,.06,.035),pearl,10)
beam('Valve bridge',(.28,.18,.8),(.72,.28,.8),.06,.08,brass)
for z,r,m in ((.12,.94,walnut),(.33,.86,plum)):
    barrel('Listener riser',(-.24,-.04,z),r,.24 if m is walnut else .2,m,n=26).scale.y=.7
    arc('Riser lip',(-.24,-.04,.24 if m is walnut else .43),r,.025,gold,n=26,h=r*.7)
for k in range(5):
    a=pi+.3+k*.52
    x,y,z=-.24+.7*cos(a),.02+.42*sin(a),.43
    on=k in (0,2,3)
    barrel('Listener base',(x,y,z+.05),.15,.1,walnut,n=12)
    barrel('Listener gown',(x,y,z+.27),.13,.36,(teal if on else slate),n=12,end=.06)
    ball('Listener head',(x,y,z+.54),(.1,.09,.11),ivory if on else stone,10)
    for s in sides: ball('Listener ear',(x+s*.1,y-.01,z+.57),(.05,.03,.07),ivory if on else stone,8)
    if on: star('Group star',x,y-.14,z+.3,.085,glint)
    else: line('No group mark',(x-.05,y-.13,z+.3),(x+.05,y-.13,z+.3),.014,ink,5)

prop('advisory-dance-card','An embossed programme on a slim easel. A clip-on arrow points across it. The sender has a portrait inset above four empty zeros.')
for s in sides: beam('Card easel',(s*.8,-.3,.05),(s*.72,.3,1.3),.07,.07,walnut,.01)
for s in sides: block('Easel foot',(s*.8,-.24,.03),(.2,.32,.06),walnut,.01)
beam('Card ledge',(-1.0,-.21,.2),(1.0,-.21,.2),.11,.1,gold,.012)
lean=(-.32,0,0)
E=V((0,sin(.32),cos(.32)))
N=V((0,-cos(.32),sin(.32)))
at=lambda x,u,d=0:V((x,-.0,.88))+E*u+N*d
block('Programme back',at(0,0),(2.06,.06,1.34),plum,.024,lean)
for s in sides: block('Programme leaf',at(s*.5,0,.045),(.96,.04,1.22),pearl,.012,lean)
line('Programme cord',at(0,-.62,.08),at(0,.62,.08),.022,gold,7)
for s in sides:
    line('Emboss',at(s*.5-.4,.54,.07),at(s*.5+.4,.54,.07),.012,gold,5)
    line('Emboss',at(s*.5-.4,-.54,.07),at(s*.5+.4,-.54,.07),.012,gold,5)
barrel('Originator inset',at(-.5,.24,.07),.24,.03,teal,N,22)
arc('Originator frame',at(-.5,.24,.09),.24,.025,gold,u=X,v=E,n=22)
ball('Originator face',at(-.5,.27,.09),(.09,.03,.11),stone,10)
barrel('Originator collar',at(-.5,.12,.09),.12,.02,red,N,12)
for i in range(4):
    x=-.8+i*.2
    arc('Embossed zero',at(x,-.28,.075),.065,.018,ink,u=X,v=E,n=14,h=.11)
    if i<3: ball('Zero stop',at(x+.1,-.38,.075),.017,ink,6)
with joint('advice_arrow',at(.5,.1,.1)):
    r=lambda x,u,d=0:X*x+E*u+N*d
    shape=[(-.38,-.07),(.08,-.07),(.08,-.19),(.38,0),(.08,.19),(.08,.07),(-.38,.07)]
    mesh('Advice arrow',[r(x,u,-.02) for x,u in shape]+[r(x,u,.03) for x,u in shape],
         [tuple(reversed(range(7))),tuple(range(7,14))]+[(k,(k+1)%7,(k+1)%7+7,k+7) for k in range(7)],red)
    for x in (-.26,.0): barrel('Arrow clip',r(x,0,.05),.04,.04,gold,N,10)
for i in range(3): line('Dance line',at(.2,-.24-.1*i,.07),at(.8-.15*(i%2),-.24-.1*i,.07),.012,brass,5)

prop('door-usher-automaton','An oak hand on a jointed arm lifts the velvet cord. A second post holds the other end.')
barrel('Usher foot',(-.3,.1,.06),.33,.12,iron,n=16)
barrel('Usher foot rim',(-.3,.1,.12),.31,.03,gold,n=16)
line('Usher post',(-.3,.1,.12),(-.3,.1,1.1),.1,plum,12,.08)
for z in (.34,.72): barrel('Post ring',(-.3,.1,z),.125,.05,gold,n=14)
disk('Shoulder cog',(-.3,.04,1.16),.18,brass,.2,12)
for k in range(8): block('Shoulder tooth',(-.3+.2*cos(k*tau/8),.04,1.16+.2*sin(k*tau/8)),(.06,.13,.06),gold,.006,(0,-k*tau/8,0))
elbow=V((-.45,-.05,1.62))
wrist=V((-.1,-.16,1.82))
beam('Upper arm',(-.3,-.06,1.16),elbow,.13,.12,honey,.016)
disk('Elbow',elbow-Y*.05,.1,gold,.14,14)
beam('Forearm',elbow,wrist,.12,.11,oak,.016)
barrel('Cuff',wrist,.12,.12,pearl,wrist-elbow,14)
palm=wrist+V((.13,-.02,.1))
ball('Oak palm',palm,(.18,.1,.17),blond,12)
for k in range(4):
    a=1.72-.4*k
    p=palm+V((.13*cos(a),-.02,.13*sin(a)))
    q=p+V((.17*cos(a),-.03,.17*sin(a)))
    t=q+V((.11*cos(a-.5),-.05,.11*sin(a-.5)))
    line('Finger joint',p,q,.05,blond,8)
    ball('Knuckle',q,.048,gold,8)
    line('Finger tip',q,t,.046,blond,8,.036)
line('Oak thumb',palm+V((-.1,-.05,.02)),palm+V((-.12,-.14,.16)),.05,blond,8)
barrel('Rest foot',(.46,.1,.05),.18,.1,iron,n=14)
line('Rest post',(.46,.1,.1),(.46,.1,1.0),.05,brass,10)
ball('Rest knob',(.46,.1,1.06),.085,gold,12)
cord=[palm+V((.06,-.13,-.02)),V((.12,-.15,1.42)),V((.24,-.1,1.06)),V((.36,-.02,.88)),V((.46,.05,.94))]
sweep('Velvet cord',cord,.055,red,10)
for p in (cord[0],cord[-1]): ball('Cord ferrule',p,.075,gold,10)
line('Cord tassel',cord[2]-Z*.04,cord[2]-Z*.3,.03,gold,8,.07)

prop('passive-pond-grate','A hinged iron grate covers the pool. A single reed has found one slot, and its lily stays inside.')
k=.56
oval('Pond stone',.08,1.3,.16,slate,k)
oval('Pond lip',.19,1.24,.08,stone,k)
oval('Pond water',.235,1.08,.02,water,k)
for r in (.4,.72): arc('Pond ripple',(-.1,0,.25),r,.014,aqua,n=26,h=r*k)
arc('Grate rim',(0,0,.36),1.1,.055,iron,n=30,h=1.1*k)
for i in range(9):
    x=(i-4)*.24
    d=1.08*k*(1-(x/1.1)**2)**.5
    if i==6:
        line('Parted bar',(x+.06,-d,.36),(x+.09,0,.36),.036,steel,7)
        line('Parted bar',(x+.09,0,.36),(x+.06,d*.98,.36),.036,steel,7)
    else: line('Grate bar',(x,-d,.36),(x,d,.36),.036,steel,7)
line('Grate tie',(-1.08,0,.37),(1.08,0,.37),.034,iron,7)
for s in sides:
    block('Grate hinge',(s*.38,.63,.3),(.24,.14,.24),brass,.016)
    line('Grate hinge pin',(s*.38-.15,.61,.43),(s*.38+.15,.61,.43),.045,gold,10)
block('Grate latch',(0,-.64,.31),(.26,.1,.2),gold,.014)
disk('Latch eye',(0,-.695,.32),.05,ink,.02,10)
sweep('Lone reed',[(.4,.05,.24),(.38,.04,.7),(.44,.03,1.08),(.4,.02,1.3)],.026,leaf,7)
line('Reed mace',(.41,.02,1.2),(.4,.02,1.52),.07,copper,10,.06)
line('Reed tip',(.4,.02,1.52),(.4,.02,1.61),.016,gold,6,.005)
sweep('Reed leaf',[(.39,.04,.42),(.58,.02,.78),(.8,-.02,.92)],[.05,.045,.008],moss,6)
sweep('Reed leaf',[(.39,.04,.5),(.24,.02,.86),(.06,-.02,.98)],[.045,.04,.008],leaf,6)
ball('Pond lily',(-.52,-.1,.27),(.24,.15,.03),moss,14)
for j in range(6):
    a=j*tau/6
    line('Pond petal',(-.52,-.1,.29),(-.52+.13*cos(a),-.1+.09*sin(a),.34),.035,blush,6,.008)

prop('boundary-folding-table','Two angled leaves meet at an adjustable brass crease. Four weights hold a ruled map flat on either side.')
for s in sides:
    for y in sides:
        line('Turned leg',(s*1.22,y*.48,.05),(s*1.1,y*.42,.78),.05,walnut,10,.075)
        barrel('Leg shoe',(s*1.22,y*.48,.035),.085,.07,brass,n=12)
        barrel('Leg collar',(s*1.17,y*.455,.36),.085,.06,gold,n=10)
    beam('Leg stretcher',(s*1.18,-.45,.24),(s*1.18,.45,.24),.06,.06,brass)
slope=.13
for s in sides:
    r=(0,s*slope,0)
    top=lambda x,y,d=0:V((s*x,y,.99-x*sin(slope)+d))
    block('Table leaf',top(.72,0,-.05),(1.42,1.28,.1),walnut,.02,r)
    block('Boundary map',top(.7,0,.015),(1.26,1.04,.025),pearl,.004,r)
    for i in range(4): block('Subnet strip',top(.2+i*.3,.0,.034),(.2,.86,.012),((jade,aqua,jade,aqua) if s<0 else (iris,blush,iris,blush))[i],0,r)
    for y in sides:
        barrel('Corner weight',top(1.26,y*.5,.08),.1,.12,brass,n=14,end=.07)
        ball('Weight knob',top(1.26,y*.5,.16),.045,gold,8)
block('Crease rail',(0,0,1.0),(.09,1.34,.08),gold,.014)
for y in sides:
    disk('Crease screw',(0,y*.62,1.12),.09,copper,.05,12)
    line('Crease post',(0,y*.62,.96),(0,y*.62,1.12),.03,steel,8)
beam('Crease scale',(-.42,-.66,.83),(.42,-.66,.83),.08,.03,ink)
for i in range(7): line('Scale tick',(-.36+i*.12,-.677,.8),(-.36+i*.12,-.677,.86),.009,glint,5)
board('Crease marker',[(-.05,.77),(.05,.77),(0,.86)],-.672,.02,red)

prop('return-minuet-floor','A parquet turntable extends beyond the invitation. One pair of shoe tracks goes out, an offset pair comes back.')
k=.5
oval('Turntable drum',.06,1.42,.12,iron,k,32)
oval('Turntable rim',.13,1.42,.05,gold,k,32)
oval('Parquet floor',.165,1.35,.05,walnut,k,32)
for i in range(16):
    a=i*tau/16
    b=(i+1)*tau/16
    p=lambda t,r:V((r*cos(t),r*k*sin(t),.196))
    mesh('Parquet wedge',[p(a,.82),p(a,1.3),p(b,1.3),p(b,.82)],[(0,1,2,3)],honey if i%2 else cedar)
arc('Linked track',(0,0,.205),1.06,.018,gold,n=36,h=1.06*k)
def shoe(x,y,a,m):
    """Sole and heel, pointing along the direction of travel."""
    r=(0,0,a)
    u=V((-sin(a),cos(a),0))
    ball('Shoe sole',V((x,y,.225))+u*.06,(.066,.115,.022),m,10,r)
    ball('Shoe heel',V((x,y,.225))-u*.105,(.052,.05,.022),m,8,r)
for s in sides:
    for j in sides:
        t=(pi if s<0 else 0)+j*.4
        for q in sides:
            shoe(1.09*cos(t)+q*.085*cos(t),1.09*k*sin(t)+q*.03*sin(t)+q*j*.05,t,pearl if s<0 else red)
for i in range(7):
    a=-pi/2+(i-3)*.19
    x,y=1.4*cos(a),1.4*k*sin(a)
    ball('Turntable bearing',(x,y,.06),(.05,.03,.05),steel,8)
for s in sides:
    line('Return post',(s*1.16,.38,.16),(s*1.16,.38,.62),.035,brass,8)
    ball('Return lamp',(s*1.16,.38,.68),.07,amber,10)
sweep('Return garland',[(-1.16,.38,.62),(-.6,.5,.7),(0,.56,.735),(.6,.5,.7),(1.16,.38,.62)],.024,red,7)

prop('revision-cloakroom','The cedar carousel turns two open bays. One rail is plain. The other keeps a mask on every hanger.')
oval('Cloakroom base',.1,1.18,.2,walnut,.62,28)
oval('Cloakroom track',.22,1.16,.05,gold,.62,28)
oval('Cloakroom floor',.26,1.1,.04,plum,.62,28)
block('Cedar divider',(0,-.02,1.3),(.1,1.06,2.06),cedar,.016)
block('Cedar back',(0,.38,1.3),(1.96,.08,2.06),walnut,.012)
for i in range(9): block('Cedar plank',((i-4)*.215,.33,1.3),(.19,.03,2.0),cedar if i%2 else oak,.008)
for s in sides:
    line('Cloak post',(s*1.0,-.1,.26),(s*1.0,-.1,2.36),.06,gold,12)
    line('Cloak rail',(s*.06,-.24,2.02),(s*.98,-.14,2.02),.035,brass,10)
    for i in range(3):
        x=s*(.24+i*.27)
        y=-.24+.02*i
        arc('Hanger hook',(x,y,2.02),.05,.014,steel,-.6,pi,X,Z,10)
        if s<0:
            line('Plain hanger',(x-.12,y,1.86),(x,y,1.96),.018,honey,6)
            line('Plain hanger',(x+.12,y,1.86),(x,y,1.96),.018,honey,6)
        else: domino(x,y-.04,1.9,.128,(jade,iris,red)[i])
        barrel('Dance cloak',(x,y,1.3),.15,1.0,((slate,stone,slate) if s<0 else (teal,plum,ruby))[i],n=10,end=.075).scale.y=.7
        rivet((x,y-.09,1.72),.026,gold)
oval('Cloakroom crown',2.42,1.16,.16,cedar,.62,28)
oval('Crown trim',2.5,1.18,.04,gold,.62,28)
oval('Crown dome',2.6,1.0,.18,ruby,.62,28,.3)
ball('Crown knob',(0,0,2.73),.085,gold,12)
for s in sides:
    disk('Revision medal',(s*.5,-.7,2.42),.15,ink,.05,16)
    ring('Medal rim',(s*.5,-.725,2.42),.14,.018,gold,16)
    for j in range(1 if s<0 else 2): line('Revision stroke',(s*.5+(j-(0 if s<0 else .5))*.08,-.735,2.35),(s*.5+(j-(0 if s<0 else .5))*.08,-.735,2.49),.018,paper,6)
    block('Medal arm',(s*.5,-.62,2.42),(.08,.12,.08),brass)
block('Turn handle',(0,-.6,.3),(.5,.07,.07),gold,.012)

prop('observatory-stair-winch','A newel, cable drum and counterweight wait in the wings. The stowed treads unfold into the room stair only after O08.')
barrel('Winch base',(0,0,.06),.74,.12,walnut,n=20)
barrel('Winch base rim',(0,0,.12),.72,.03,gold,n=20)
line('Newel',(0,0,.1),(0,0,2.6),.12,teal,12)
for z in (.5,1.5,2.3): barrel('Newel band',(0,0,z),.16,.06,gold,n=14)
beam('Winch yoke',(-.86,0,2.62),(.86,0,2.62),.13,.12,iron,.016)
for s in sides:
    disk('Yoke pulley',(s*.8,-.05,2.62),.17,brass,.1,18)
    ring('Pulley groove',(s*.8,-.11,2.62),.15,.022,gold,18)
barrel('Newel cap',(0,0,2.76),.17,.16,ruby,n=12,end=.06)
ball('Newel star',(0,0,2.87),.06,glint,10)
barrel('Cable drum',(0,-.34,.86),.3,.5,oak,X,18)
for s in sides: barrel('Drum cheek',(s*.27,-.34,.86),.38,.05,brass,X,18)
for i in range(5): barrel('Drum cable',(-.16+i*.08,-.34,.86),.325,.045,ivory,X,18)
for s in sides: beam('Drum bracket',(s*.32,-.1,.12),(s*.32,-.34,.86),.08,.09,iron)
beam('Winch crank',(.36,-.34,.86),(.36,-.6,1.08),.05,.06,steel)
line('Winch grip',(.34,-.6,1.08),(.56,-.6,1.08),.05,red,10)
line('Lift cable',(-.8,-.12,2.62),(-.8,-.12,1.0),.018,ivory,6)
line('Lift cable',(.8,-.12,2.62),(.8,-.12,1.0),.018,ivory,6)
with joint('counterweight',(-.8,-.12,1.86),'phase','raise',-.92,'proven'):
    barrel('Counterweight',(0,0,0),.17,.46,copper,n=14,end=.13)
    barrel('Weight band',(0,0,.0),.165,.06,gold,n=14)
    ring('Weight eye',(0,0,.29),.055,.02,steel,10)
with joint('stowed_stair',cue='phase',effect='retire',value='proven'):
    for i in range(6):
        block('Stowed tread',(.66,.02,.2+i*.1),(.6,.6,.06),oak if i%2 else honey,.012,(0,0,.16*(i-2.5)))
    line('Stowed spindle',(.66,.02,.12),(.66,.02,1.0),.035,gold,8)
save()
