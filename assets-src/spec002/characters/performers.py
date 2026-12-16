# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Silhouettes, costume, expression and short gestures for the first cast."""
from cast import (V, X, Y, Z, U, N, pi, tau, sin, cos, radians, sides, orb, turn, patch, finish, joint,
                  sweep, part, arc, relief, eye, program, box, button, ink, midnight, iron, walnut,
                  brass, gold, teal, peacock, milk, ivory, copper, silver, silk, wax, mint,
                  parchment, amber, wick, sky)


def cap(p, radius, field, stripe, seal):
    """Rolled visor and an enamel badge set in a turned brass mount."""
    turn('Oilcloth peak', p, [(radius*.78,-4),(radius,0),(radius*1.06,6),(radius,12),
         (radius*.76,16),(radius*.22,19)], field, 26, U)
    turn('Cap braid', p, [(radius*.84,-4),(radius*.97,0),(radius*1.02,4)], stripe, 26, U)
    arc('Gilt pipe',p+U*4,radius*1.01,radius*1.01,1.1,gold,a=X,b=N)
    orb('Lacquer visor',p+N*radius*.64-U*3,(radius*.85,radius*.55,3),midnight,22,9,-.25)
    boss = p+N*(radius+1)+U*6
    button('Crown',boss,9,4,brass,N,8)
    button('Crown bevel',boss+N*2,7.4,2.4,gold,N,8)
    button('Crown field',boss+N*3,5.6,2.4,teal,N,8)
    seal(boss+N*4.6)
    for k in sides:
        button('Braided stud',p+N*radius*.73+X*radius*.68*k,2.2,2.5,gold,N,9)


def switchmaster():
    skin = finish('Walnut skin','d4804c',.04,.61)
    cheek = finish('Rouge','b94d30',.04,.61)
    hair = finish('Moon silver','ddd4bf',.14,.48)
    curl = finish('Silver in shade','9aa5a0',.11,.58)
    iris = finish('Hazel','773921')
    p = -X*8-Y*87
    patch('Soles · court floor',p+.16*Z,51,34,.9)
    for k in sides:
        foot = p+k*21*X
        box('Boot sole',foot-4*Y+2*Z,(20,29,4),ink,1.65)
        orb('Boot toe',foot+6*Z-8*Y,(10,13,6),walnut,16)
        turn('Stacked boot',foot,[(8,3),(8,14),(10,17),(10,22)],midnight)
        button('Gaiter',foot+16*Z,10.5,4,gold,Z)
        button('Brass knee',foot+22*Z-7*Y,6,6,brass,-Y)
        button('Knee pin',foot+22*Z-11*Y,3.5,3,gold,-Y,6)
        for j in range(3):
            sweep('Waxed lace',[foot-6*X-9*Y+(7+j*3)*Z,foot+6*X-9*Y+(10+j*3)*Z],.8,parchment)
    turn('Double-breasted coat',p,[(31,20),(34,24),(29,40),(31,55),(37,67),(31,74),(17,80)],teal,28,depth=.8)
    turn('Tail piping',p,[(34,23),(34,26)],gold,28,depth=.8)
    turn('Belt',p,[(31,35),(30,41)],walnut,26,depth=.83)
    box('Tongue buckle',p-26*Y+38*Z,(14,3,8),gold,1)
    box('Buckle slot',p-28*Y+38*Z,(8,2,4),ink,.7)
    for k in sides:
        sweep('Coat braid',[p+X*k*x+Y*y+Z*z for x,y,z in
              [(25,-19,72),(19,-27,68),(23,-24,63),(8,-27,47),(5,-27,34)]],1.9,gold)
        for h in (46,54,62):
            button('Coat fastener',p+X*7*k-Y*27+Z*h,2.1,2.5,gold,-Y,9)
        shoulder = p+X*30*k+63*Z
        orb('Puffed sleeve',shoulder,(14,14,16),teal)
        turn('Shoulder board',shoulder+10*Z,[(16,-2),(15,2),(11,5)],brass,16,depth=.82)
        arc('Shoulder edging',shoulder+10*Z,16,14,1.3,gold,b=Y)
        for j in range(6):
            q=shoulder + X*k*(4+j*2.1) - Y*(14-j*1.15) + Z*9
            sweep('Bullion fringe',[q,q+X*k-Z*8],[1.18,.72],gold,6)
        elbow = shoulder+k*12*X-7*Y-19*Z
        sweep('Oilskin sleeve',[shoulder,elbow],[13,10],teal,14)
        orb('Elbow joint',elbow,(11,11,11),midnight)
        button('Elbow cap',elbow+11*X*k,6,3,gold,k*X)
        if k < 0:
            hand = p-X*33-24*Y+36*Z
            sweep('Left forearm',[elbow,hand],[11,8],teal,14)
            button('Left cuff',hand.lerp(elbow,.22),10,7,gold,hand-elbow)
            orb('Left palm',hand,(8,8,7),skin)
            for j in range(2):
                handle=hand+X*(7*j-2)+N*8-7*U
                arc('Key bow',handle,4,4,1.4,gold,steps=14)
                sweep('Signal key',[handle-4*U,handle-(12+3*j)*U],1.45,gold)
                sweep('Key bit',[handle-(11+3*j)*U,handle-(11+3*j)*U+4*X],1.54,gold)
            for finger in range(4):
                orb('Finger',hand+X*(finger*3.4-5)-6*Y,(1.9,4.8,3),skin,9,6)
    turn('Silk neck stock',p,[(23,69),(26,75),(20,82),(15,86)],wax,22)
    for k in sides:
        orb('Stock fold',p+k*7*X+76*Z-Y*20,(10,8,6),silk,12,8,0,k*.41)
    button('Gorget',p+76*Z-Y*27,6.3,4,gold)
    button('Gorget gem',p+76*Z-Y*27+N*3,4.1,3,mint)
    # The mirror handle and all the fingers turn together at the elbow.
    elbow = p+42*X-7*Y+44*Z
    joint('show_mirror',elbow)
    hand = p+58*X-33*Y+63*Z
    sweep('Right forearm',[elbow,elbow.lerp(hand,.74),hand],[11,10,7],teal,14)
    button('Right gold cuff',hand.lerp(elbow,.28),10,9,gold,hand-elbow)
    button('Right cuff lining',hand.lerp(elbow,.12),8,5,milk,hand-elbow)
    orb('Right palm',hand,(8,9,7),skin)
    centre = hand+13*X+34*U+N*4
    sweep('Mirror shaft',[hand-4*X-11*U+N*4,centre],[3.8,2.4],brass,10)
    button('Shaft finial',hand-4*X-12*U+N*4,5,4,gold)
    for i in range(3):
        orb('Curled finger',hand+N*6-U*(i*3-3),(5.4,2.8,2.5),skin,9,6)
    orb('Thumb',hand-X*5+N*6+3*U,(3,3,4.8),skin,10,6,0,-.44)
    button('Port mirror case',centre,19,6,midnight)
    arc('Outer rim',centre+N*2,18,18,2,gold)
    button('Silvered port mirror',centre+N*4,15.3,2,sky,N,24)
    for i in (-5,2):
        a=centre+N*5.3+X*i
        sweep('Reflected light',[a-6*X-8*U,a+6*X+8*U],1.45 if i<0 else .72,milk)
    head = p+111*Z
    joint('consider',head-25*Z)
    orb('Back hair',head-8*N,(33,29,32),curl,22,14)
    orb('Twist',head-19*N+X*28+U*10,(17,18,19),hair)
    orb('Face',head+N*3,(27,25,29),skin,26,16)
    for k in sides:
        for i in range(5):
            v = head+X*k*(24+i*1.8)+N*3+U*(16-i*6)
            orb('Silver curl',v,(9-i*.85,9,8.8),hair if i%2 else silver)
            arc('Hairpin',v+N*8,4.7,5,.84,milk,.4,3.5,steps=9)
        ear = head+25*k*X+N*10-6*U
        orb('Ear',ear,(5,5,8),skin)
        arc('Pearl loop',ear+N*4-6*U,3,4,1,gold,steps=12)
        orb('Pearl',ear+N*5-10*U,(3.5,3.5,4.1),milk)
        orb('Cheek',head+X*k*15+N*22-9*U,(6,4,4),cheek)
        centre = head+11*k*X+27*N+U*1.5
        eye(centre,5.1,1,milk,iris)
        arc('Spectacle bezel',centre+N*6.8,9.3,9.3,2.5,walnut)
        arc('Spectacle rim',centre+N*8,9.4,9.4,1.45,gold)
        arc('Spectacle highlight',centre+N*9,9.5,9.5,.85,milk,1.7,2.8,steps=8)
        sweep('Temple hinge',[centre+k*X*9+N*7,centre+k*X*12+N*6,ear+U*7],1.25,gold)
        sweep('Raised brow',[centre+X*k*x+U*(y+k) for x,y in [(-7,11),(0,14),(7,12)]],[1,2.3,1],walnut)
    sweep('Nose bridge',[head+X*k*3+N*34+U*3 for k in sides],1.6,gold)
    orb('Nose',head+N*29-U*5,(4.5,5,4.2),skin)
    sweep('Smile',[head+N*(28-abs(x)*.22)+X*x+U*(-13+.049*x*x+.17*x) for x in range(-8,9,2)],
          [1,1.5,1.55,1.5,1.4,1.33,1.22,1,.72],walnut)
    def emblem(q):
        for i in range(3):
            t = i*tau/3
            v = q + X*sin(t)*3 + U*cos(t)*3
            sweep('Seal inlay',[q,v],.69,gold)
            button('Three gates',v,1.5,1.4,amber,N,9)
    cap(head+U*22,34,teal,gold,emblem)
    program({
        'Stand': {'consider':[(3,-3,6),(0,0,3)]},
        'Mirror': {'show_mirror':[(-18,-19,6),(-5,-9,2)], 'consider':[(6,8,9),(-1,4,6)]},
        'Nod': {'show_mirror':[(5,11,-4),(2,5,-5)], 'consider':[(17,2,8),(5,0,4)]},
    })


def registrar():
    """A pear-shaped harbour seal balances the tide book on two hind flippers."""
    coat = finish('Harbour blue fur','7e9fa9',.04,.63)
    spot = finish('Pebble grey','446374',.04,.67)
    chest = finish('Seal cream','ffe2b5',.03,.72)
    iris = finish('Seal iris','463129',.16,.15)
    p = -35*Y
    patch('Contact · low tide',p+.25*Z,73,41,.89)
    turn('Dock mat',p,[(48,0),(50,1.5),(47,4)],midnight,32,depth=.62)
    arc('Mat cord',p+3*Z,47,29,1.7,gold,b=Y)
    patch('Flipper contact',p+4.15*Z,44,25,.72)
    turn('Short seal coat',p,[(14,4),(32,9),(37,22),(36,31),(32,45),(27,60),(24,70)],coat,28,depth=.79)
    orb('Ivory bib',p-Y*20+34*Z,(25,13,25),chest,20,13)
    for k in sides:
        foot=p+k*25*X-Y*6+Z*9
        orb('Rear paddle',foot,(15,18,5),spot,16)
        for j in range(3):
            a = foot+X*k*(4*j+2)-8*Y+Z*2
            orb('Hind flipper web',a,(3.5,11,3.5),coat,10,7)
        for x,z,r in ((31,36,3.1),(26,42,2.3),(27,32,3.6),(25,49,1.8)):
            orb('Speckle',p+X*x*k-Y*16+Z*z,(r,2,r),spot,9,6)
    turn('Quay scarf',p+Z*57,[(27,0),(31,4),(30,11),(26,13)],wax,26,depth=.84)
    arc('Bound silk',p+65*Z,30,25.3,1.6,silk,b=Y)
    arc('Lower thread',p+60*Z,30,25,1,gold,b=Y)
    knot = p-26*Y+61*Z-17*X
    orb('Bow',knot,(8,6,6),silk)
    for end in (-11,1):
        sweep('Flying ends',[knot,knot+X*end-Y*3-Z*6,knot+X*(end-6)-Y*4-Z*18],[4.6,4.4,2.5],wax,9)
    # The hinged register is at rest on the lap. Its punched edge and thread
    # sit proud of both page blocks and follow the same spine.
    ledger = p-Y*33+Z*20
    for k in sides:
        a = ledger+X*16*k+Z*2
        box('Book cover',a,(34,26,3.8),walnut,1,0,-.16*k)
        box('Page block',a+Z*2.6,(32,24,3.5),parchment,1,0,-.16*k)
        box('Tide paper',a+Z*5,(32,24,1.6),ivory,.54,0,-.16*k)
        for row in range(4):
            box('Tide entry',a+Y*(8-4.75*row)+Z*6,(23-(row%2)*7,1.5,.72),walnut,.26,0,-.16*k)
    sweep('Tide spine',[ledger-13*Y,ledger+13*Y],2.3,gold)
    for y in (-10,0,10):
        button('Book hinge',ledger+Y*y,3,2.5,brass,Y,9)
    left = p-27*X+47*Z
    joint('call',left)
    tip = p-49*X-24*Y+35*Z
    sweep('Left flipper',[left,left-X*9+Z,left-X*17-Y*7,tip,tip-X*2-Y*5-Z*4],
          [10,11,10.4,8,2.5],coat,14)
    for i in range(3):
        a = tip+X*i*2+Z*(i*3)
        sweep('Fore flipper ribs',[a+N*5+Z*3,a-2*Y,a-Y*8-Z*6],[2.4,2,1],spot,8)
    right = p+27*X+46*Z
    joint('stamp',right)
    tip = p+36*X-Y*33+45*Z
    sweep('Right flipper',[right,right+X*10,right+X*16-Y*13,tip,tip-X*9],
          [10.5,11.5,10,9,4],coat,14)
    for j in range(3):
        a = tip+Z*(j*3-2)+N*5
        sweep('Finger web',[a+X*4,a+3*N,a+3*N-X*8],[2.8,2.3,1.6],spot)
    die = tip-X*9-Z*7
    turn('Stamp handle',die,[(7,-3),(8,1),(4,5),(4,12),(6,16),(4,18)],walnut,16)
    button('Stamp die',die-4*Z,9,5,gold,Z,16)
    button('Wax face',die-7*Z,7.7,2,wax,Z,16)
    button('Stamp knob',die+Z*16,6,4,gold,Z)
    head = p+90*Z-Y*3
    joint('listen',head-24*Z)
    orb('Rounded skull',head,(36,30,32),coat,26,16)
    for k in sides:
        centre = head+X*k*15+N*26+U*3
        orb('Eye surround',centre-3*N,(10,5.1,10),spot,16,9)
        eye(centre,7.8,1,ink,iris)
        sweep('Eyebrow',[centre+X*k*x+U*(12+k+h)-N*2 for x,h in [(-7,0),(-2,2),(5,1),(9,-2)]],
              [1.3,1.9,1.7,.68],midnight,8)
        for x,z,r in ((27,14,2.5),(30,8,1.8),(25,11,1.4)):
            orb('Fleck',head+X*k*x+N*(18 if x<28 else 15)+U*z,(r,2.6,r),spot,8,6)
        muzzle = head+N*30+X*k*9-10*U
        orb('Muzzle',muzzle,(15,13,12),chest,18,11)
        for i in range(-1,2):
            follicle = muzzle+N*11+X*k*7+3.8*U*i
            orb('Whisker follicle',follicle,(1.42,)*3,walnut,8,6)
            sweep('Silver whisker',[follicle,follicle+X*k*10+2*N,follicle+X*26*k+U*(1+4*i),
                 follicle+X*(39-abs(i)*2)*k+U*(6*i-1),follicle+X*(46-abs(i)*3)*k+U*(8*i-5)],
                 [.88,.87,.82,.73,.36],milk,6)
    nose=head+N*43-U*4
    orb('Velvet nose',nose,(8,5.6,5.1),ink,18)
    orb('Nose glint',nose+N*5+U*2-X*2,(2.6,1,1.3),milk,10,7)
    sweep('Cupid bow',[nose-5*U,nose-11*U],1.1,walnut)
    for k in sides:
        arc('Upturned lip',nose+k*5*X-10*U,5,3,1.18,walnut,pi,2*pi,steps=10)
    def bell(q):
        arc('Bell halo',q,3.6,3.6,1.03,mint,steps=15)
        button('Call button',q+N,1.6,1.5,wick)
    cap(head+26*U,34,teal,brass,bell)
    program({
        'Stand': {'listen':[(2,3,6),(-1,1,4)]},
        'Call': {'call':[(23,88,5),(8,53,7)], 'listen':[(-10,-13,11),(-4,-9,9)]},
        'Listen': {'listen':[(7,12,16),(1,8,13)], 'stamp':[(-17,-9,9),(-8,0,7)]},
        'Stamp': {'stamp':[(23,-8,-9),(8,-2,0)], 'listen':[(12,1,11),(3,0,8)]},
        'Wait': {'listen':[(9,-11,-18),(5,-5,-4)], 'call':[(1,14,0),(0,7,0)]},
    })


def echoes():
    """An iridescent magpie steps out of silver and offers a second copy."""
    plume = finish('Blue-black primaries','18364b',.36,.34)
    feather = finish('Satin pinions','409187',.46,.3)
    claret = finish('Mulberry lining','762142',.16,.43)
    reflection = finish('Deep mirror','0c444d',.65,.2,.09)
    glass = finish('Tinted lens','df6927',.27,.22,.47)
    pearl = finish('Cold silver','bfffe5',.48,.21,.18)
    patch('Floor under the mirror',Z*.18,112,44,.9)
    for k in sides:
        post = X*k*89+Y*25
        box('Mirror foot',post+5*Z,(39,57,10),iron,3)
        box('Foot edging',post+10*Z,(34,45,4),gold,1.5)
        turn('Trunnion post',post,[(15,10),(16,13),(11,21),(8,26),(7,99),(15,104),(14,112)],brass,12)
        for z in (23,38,86,98):
            button('Trunnion collar',post+Z*z,12,6,iron,Z)
            button('Fine gold band',post+Z*(z+3),12,2,gold,Z)
        spindle=post+Z*101
        button('Axle',spindle,12,36,brass,X)
        button('Bearing',spindle-5*Y,16,8,midnight,-Y,16)
        button('Lens',spindle-10*Y,11,6,amber,-Y)
        button('Lens highlight',spindle-13*Y,6,3,wick,-Y)
        for t in (0,.5,1,1.5):
            button('Bolted foot',post+X*11*cos(t*pi)+Y*18*sin(t*pi)+Z*12,2.6,3,brass,Z,6)
    # The tilted silver is genuinely behind the beak and folded wings.
    mirror=Y*23+Z*109
    up = (Z+Y*.18).normalized()
    normal=X.cross(up)
    turn('Silvered mirror',mirror,[(74,-7),(79,-3),(79,1),(75,4)],reflection,56,normal,1.28)
    for radius,gauge,offset,mat in ((82,7,-1,walnut),(81,4.7,4,brass),(78,2,8,gold),(72,2,6,sky)):
        arc('Oval frame',mirror+normal*offset,radius,radius*1.28,gauge,mat,b=up,steps=62)
    for i in range(40):
        angle=tau*i/40
        q=mirror+normal*9+X*81*cos(angle)+up*103.6*sin(angle)
        button('Mirror rivet',q,2.2,2.7,gold,normal,7)
    for radius in (65,54,43):
        arc('Echo inset',mirror+normal*6,radius,radius*1.28,1.8,feather,b=up,steps=52)
    for k in sides:
        for j in range(4):
            pt=mirror+normal*7+k*X*(60-j*3)+up*(j*14-30)
            sweep('Mirror glimmer',[pt,pt+7*k*X+12*up],[1.6,.4],sky,5)
    gem=mirror+up*105+N*8
    for r,shift,mat in ((16,0,walnut),(13,2,gold),(9,4,amber),(4,6,wick)):
        button('Crown diamond',gem+N*shift,r,4,mat,N,4)
    p = -Y*20
    turn('Black return',p,[(60,0),(63,3),(58,9),(56,11)],midnight,28,depth=.54)
    arc('Threshold lip',p+Z*7,59,32,2.7,gold,b=Y,steps=38)
    patch('Shadows on the lip',p+11.15*Z,51,27,.91)
    for k in sides:
        foot=p+X*17*k
        box('Talon sole',foot+Z*13,(22,25,4),walnut,1.5)
        turn('Segmented ankle',foot,[(9,15),(11,20),(7,23),(8,43)],brass,12)
        for j in range(3):
            a = foot+Z*16-X*(6-6*j)
            sweep('Talon',[a,a-9*Y+2*Z,a+2*(j-1)*X-17*Y-Z*3],[3,3.5,.8],gold,8)
        button('Spat',foot+Z*28,11,8,iron,Z)
        button('Ankle ring',foot+Z*23,12,4,gold,Z)
        button('Pivot',foot+Z*33-Y*9,5,5,brass,-Y)
        button('Pivot cap',foot+Z*33-Y*13,3.5,3,gold,-Y,6)
    turn('Swallowtail coat',p,[(35,36),(39,41),(28,64),(36,84),(42,97),(28,109)],
         plume,20,depth=.71)
    bib=p-Y*28+Z*76
    relief('Waistcoat',bib,[(-20,23),(20,23),(11,-17),(0,-24),(-11,-17)],5,claret)
    for k in sides:
        relief('Gold lapel',bib+N*3,[(k*33,22),(k*14,18),(0,-8),(k*26,11),(k*22,15)],3,gold)
        relief('Folded neckcloth',bib+N*7,[(0,10),(k*20,19),(k*15,3)],4,silk)
        for i in range(5):
            root=p+X*k*(31+i*2)+Z*(93-i*4)
            sweep('Flight feather',[root,root+X*k*9-Y*3-Z*13,root+X*k*(22-i*3)+Y*9-Z*(18+i*4)],
                  [8-i*.5,6,.65],feather if i%2 else plume,10)
    button('Stock pin',bib+N*10+10*U,5.7,5,amber)
    for i in range(2):
        button('Vest button',bib+N*7-U*(12+6*i),2.2,3,gold)
    # One original, one offered copy. No glyph signals successful delivery.
    for k in sides:
        joint('offer' if k < 0 else 'copy',p+X*k*33+Z*83)
        centre=p+X*k*61+Z*(79+7*k)-Y*23
        sweep('Wing elbow',[p+X*k*33+83*Z,centre-X*k*17+12*Y-13*Z,centre-6*Z],[11,9,6],plume,14)
        for j in range(3):
            a = centre+X*k*(j*5-4)-U*11
            orb('Quill tip',a,(5,5.3,8.2),feather if j==2 else teal,11,7,0,-k*.26)
        relief('Copy edge',centre,[(-19,-11),(19,-11),(19,11),(-19,11)],4,brass)
        relief('Copy slip',centre+N*3,[(-17,-10),(17,-10),(17,10),(-17,10)],2.5,ivory)
        sweep('Envelope fold',[centre+N*4.6+X*x+U*z for x,z in [(-16,9),(0,-2),(16,9)]],1.2,walnut)
        button('Copy seal',centre+N*6,4.8,3,wax)
        arc('Copy curl',centre+N*7.7,2.3,2.3,.6,gold,0,1.66*pi,steps=12)
    head = p+Z*127
    joint('count',head-21*Z)
    orb('Crown feathers',head,(40,36,38),plume,24,16)
    for k in sides:
        for j in range(4):
            a = head+X*k*(31-j*2)-U*(2+j*4)
            sweep('Raked feather',[a,a+X*k*(9+j)-U*j+N*8,a+X*k*(18-j)-U*(j*3-8)+N*4],
                  [8,6,.67],feather if j%2 else midnight,9)
        q=head+X*k*20+U*4+N*30
        button('Goggle housing',q,20.5,11,walnut,N,22)
        arc('Copper orbital',q+N*5,18.5,18.5,2.9,copper)
        arc('Golden orbit',q+N*7,16.2,16.2,1.4,gold)
        button('Lamp eye',q+N*6,14,4,glass,N,22)
        spiral=[]
        for i in range(43):
            angle = i*.266+k
            radius = 3+i*.22
            spiral.append(q+N*9.1+X*radius*cos(angle)+U*radius*sin(angle))
        sweep('Recursive pupil',spiral,1.5,wick,7)
        orb('Pupil',q+10*N-2*X,(5,4,5),ink,12,8)
        orb('Glint',q+14*N-4*X+3*U,(2.2,)*3,milk,9,6)
        for i in range(5):
            angle=tau*(i+.2)/5
            button('Goggle pin',q+N*8+19*(X*cos(angle)+U*sin(angle)),1.8,2.1,gold,N,6)
        sweep('Sly brow',[q+N*10+X*k*x+U*(h+k*2) for x,h in [(-14,11),(-7,18),(4,22),(17,21)]],
              [2,3.6,4,1.1],ink,8)
    nose=head+N*40-U*11
    part('Folded bill',nose,[-11*X,9*X,7*U+7*N,-6*U-4*N,-9*X+N*21-18*U],
         [(2,1,0),(0,1,3),(0,4,2),(2,4,1),(1,4,3),(3,4,0)],gold,bevel=1)
    sweep('Bill ridge',[nose+U*7+N*7,nose-X*9+N*21-U*18],[2,.5],ivory)
    hat=head+U*30
    turn('Topper',hat,[(32,-2),(33,9),(39,32),(40,35),(38,38)],midnight,24,U)
    button('Wide brim',hat,49,6,brass,U,28)
    button('Brim lining',hat+U*3,47,3,plume,U,28)
    turn('Hat ribbon',hat,[(34,6),(36,16)],wax,28,U)
    medallion=hat+N*40+17*U
    button('Counting badge',medallion,13,5,gold,N,6)
    button('Badge field',medallion+N*3,10,3,midnight,N,6)
    spiral=[medallion+N*5+(X*cos(i*.32)+U*sin(i*.32))*(1+i*.19) for i in range(34)]
    sweep('Crown spiral',spiral,1.37,amber)
    program({
        'Stand': {'count':[(5,-6,-8),(0,-4,-6)]},
        'Offer': {'offer':[(-12,42,-9),(-6,21,-4)], 'copy':[(4,-20,4),(-4,-13,6)],
                  'count':[(5,-12,-16),(-3,-7,-11)]},
    })


def moth():
    """A silk moth holds one bookmark in each of its foremost pair of legs."""
    wing = finish('Ochre satin','ab4924',.17,.5)
    fringe = finish('Chestnut fringe','5e2b30',.26,.39)
    fur = finish('Honey down','f2b658',.04,.63,.14)
    p = -13*Y-4*X
    # A narrow stack of slips between the envelope and the clock.
    patch('Book shadow',p+Z*.13,45,29,.83)
    for j, colour in enumerate((wax,teal)):
        a=p+Z*5*j
        for height, w, t, mat in [(.75,54,1.5,colour),(2.5,51,2,ivory),(4.25,54,1.5,colour)]:
            box('Register',a+Z*height,(w,33,t),mat,.54)
        sweep('Spine', [a-26*X+Z*2.5+Y*k*15 for k in sides],2.2,gold,8)
        for x in range(-20,23,7):
            box('Book stitch',a+X*x-Y*16.7+Z*2.4,(2.7,.6,2.6),brass,.23)
    patch('Grip',p+Z*10.12,25,16,.79)
    turn('Velvet abdomen',p,[(4,15),(10,23),(9,35),(11,44),(8,52)],fringe,16,depth=.85)
    for i in range(4):
        turn('Golden segment',p+Z*(22+i*5),[(10,0),(10.6,1),(10,2.8)],fur,16,depth=.86)
    for k in sides:
        # Two pairs of legs support the abdomen. A third pair binds the pages.
        for j in range(2):
            toe = p+X*k*(16+j*3)+Y*(6-j*12)
            knee = toe+X*k*(1+j)+Z*(21+j*3)
            box('Moth sole',toe-Y*2+Z*11.4,(6,7,2.8),ink,.9)
            sweep('Threaded leg',[p+X*k*6+Z*(23+j*8),knee,toe+12*Z],[2.7,1.9,1.45],midnight)
            button('Knee',knee,2.7,4,gold,N,9)
            button('Ankle',toe+Z*13,2.3,3,brass,Z,9)
        hand = p+X*k*13-Y*12+37*Z
        sweep('Binding arm',[p+X*k*8+Z*41,hand+X*k*6+U*4,hand],2,walnut)
        button('Clasp',hand,3,5,gold)
        sweep('Silk bookmark',[hand,hand+X*k*2-Z*8,hand-X*k*3-Z*16-Y*6,
              hand-X*k*4-Z*28-Y*7,hand-X*k*7-Z*34-Y*9],[1.5,1.7,1.6,1.5,2],silk if k<0 else mint)
    orb('Wool thorax',p+45*Z,(14,11,12),fur,16)
    for i in range(9):
        a = p+45*Z+N*7+X*(i*3.5-14)+U*(abs(i-4)-3)
        orb('Ruff',a,(3.5,5,7),milk if i%2 else parchment,10,6,0,-.1*(i-4))
    for k in sides:
        q = p+X*7*k+Y*4+Z*44
        joint('west_fan' if k < 0 else 'east_fan',q)
        def point(x, y, z=0):
            return q+X*k*x*.75+U*y+N*z
        for upper in (True,False):
            border = ([(0,2),(6,18),(20,32),(32,40),(43,43),(49,39),(50,30),
                       (46,19),(41,12),(34,8),(18,4),(7,-1)]
                      if upper else [(0,3),(27,11),(40,12),(45,6),(45,-1),(41,-6),(42,-10),
                           (36,-15),(28,-18),(31,-26),(25,-25),(17,-21),(7,-13)])
            depth=1 if upper else -2
            label = 'Forewing' if upper else 'Hindwing'
            relief(label+' · rolled edge',q+N*depth,[(k*x*.75,y) for x,y in border],3.2,fringe,.94)
            relief(label+' · silk',q+N*(depth+1.5),[(k*(.94*x+.55)*.75,.94*y) for x,y in border],2.1,wing,.55)
            field = ([(8,9),(18,21),(32,34),(44,38),(44,27),(39,17),(31,12)]
                     if upper else [(4,1),(18,7),(34,8),(40,3),(37,-6),(28,-12),(15,-12)])
            relief('Silk window',q+N*(depth+2.8),[(k*x*.75,y) for x,y in field],1.24,teal,.32)
            vein=depth+3.3
            for i in ((2,4,7,9) if upper else (2,4,7,9)):
                x,y=border[i]
                sweep('Gold vein',[point(0,1,vein), point(.64*x,y*.42+2,vein+.6),
                     point(x*.94,y*.94,vein+.3)],[1.1,.79,.59],gold,6)
            sweep('Pale fringe',[point(.96*x,.96*y,vein+.25) for x,y in border[1:-1]],.94,gold,6)
            centre=point(34 if upper else 26,24 if upper else -3,vein+1)
            for z, radius, mat in [(0,8.6,midnight),(1,7.4,gold),(2,5.7,peacock),(3,3.9,midnight),(4,2.2,mint)]:
                button('Ocelling',centre+z*N,radius if upper else radius*.91,1.5,mat,N,14)
            for j in range(3):
                dot = point(23+j*4, 31+j*2.65, vein+1.5) if upper else point(23+j*3,-14-j*.26,vein+1)
                button('Wing pearl',dot,1.46,1.85,milk,N,8)
    head=p+Z*62-Y*6
    joint('read',head-Z*11)
    orb('Silk mask',head,(17,14,15),fur,20,12)
    for k in sides:
        q = head+X*9*k+N*11+U
        eye(q,6.1,-1,midnight,sky)
        arc('Reading spectacles',q+N*7,7.9,7.9,.95,gold,steps=20)
        antenna = head+X*6*k+12*U
        sweep('Feeler',[antenna,antenna+X*k+9*U,antenna+X*k*10+18*U,antenna+X*k*18+20*U],
              [1.4,1.1,1,.76],midnight)
        for j in range(4):
            t=antenna+X*k*(5+3*j)+U*(13+1.7*j)
            sweep('Comb',[t-3*U,t+4*U-X*k],[1.2,.4],gold,6)
        orb('Tip',antenna+X*k*18+20*U,(2,2,2),amber,10,6)
    button('Bridge',head+18*N,2.6,3,brass)
    arc('Curl of silk',head+N*14-U*7,3.4,3.4,1.09,walnut,0,pi*1.6,steps=13)
    program({
        'Stand': {'read':[(2,-6,5),(0,-3,1)]},
        'Bookmark': {'west_fan':[(-5,10,44),(4,7,11)], 'east_fan':[(-5,-10,-44),(4,-7,-11)],
                     'read':[(11,-3,-12),(3,-5,-4)]},
    })
