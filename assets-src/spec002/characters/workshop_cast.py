# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Customs, Foundry, Exchange and Quay working residents.

See workshops-cast.md for contact marks and the illustrated poses. The
room pin remains at the origin. A local offset locates each pair of feet
on the intended part of the walk or counter, outside the travellers' marks.
"""
from cast import (V, X, Y, Z, U, N, sides, sin, cos, pi, radians, orb, turn, relief,
                  eye, joint, box, patch, sweep, arc, button, finish, program,
                  ink, midnight, iron, brass, gold, walnut, teal, peacock, silver,
                  milk, amber, wick, wax, silk, mint, ivory, parchment, sky, copper)


def curve(name, p, points, widths, material, sides=8):
    return sweep(name, [p+V(v) for v in points], widths, material, sides)


def fillet(name, p, a, b, thickness, material):
    sweep(name, [p+X*x+U*y for x, y in (a,b)], thickness, material)


def stud(p, radius, colour=gold):
    button('Raised boss',p,radius,radius*.62,brass,N,9)
    button('Button',p+N*radius*.38,radius*.7,radius*.51,colour,N,10)


def palm(p, colour, r):
    orb('Palm',p,(r,r*.86,r),colour)
    for j in range(3):
        orb('Knuckle',p+X*r*.52*(j-1)+N*r*.68,(r*.29,r*.3,r*.52),colour,8,6)


def footfall(p, dx, width, depth, label, material=ink):
    patch('Pool under the feet',p+Z*.32,width*1.35+dx,depth*.86,.67)
    for side in sides:
        q=p+side*X*dx
        patch('Heel shadow',q+Z*.38,width*.83,depth*.63,.84)
        box(label,q+Z*1.5,(width,depth,3),material,1.2)


def footboard(x, y, height, width, lining, bottom=0):
    """An oak-mounted footrest, at the service hatch or on the jetty."""
    p=V((x,y,bottom))
    patch('Footboard contact',p+Z*.3,width*.50,16,.83)
    for k in sides:
        heel=p+X*k*(width*.5-6)
        box('Step foot',heel+Z*3,(11,28,6),iron,1.6)
        box('Upright',heel+Z*height*.5,(8,18,height-2),teal,1.5)
        for z in (8,height-9):
            box('End collar',heel+Z*z,(11,22,6),brass,1.5)
            stud(heel+Z*z-Y*11,2.4)
    top=p+Z*height
    box('Step underlay',top-6*Z,(width+1,38,8),gold,1.7)
    box('Step cover',top-2*Z,(width,37,4),lining,1.2)
    return top


def bridge(x, lining):
    """A narrow saddle over the coupler. Pads land on both counters,
    leaving the shaft, apprentice and Photon clear below the step."""
    p=V((x,-117,84))
    for k in sides:
        arm=p+X*39*k
        patch('Pad contact',arm+Z*.18,11,18,.8)
        box('Step foot',arm+Z*1.5,(13,28,3),iron,1)
        stud(arm+3*Z-14*Y,2.5)
    box('Crosspiece',p+Z*5,(90,29,4),brass,1.4)
    box('Rim',p+Z*7.5,(92,32,2.5),gold,1)
    box('Saddle',p+Z*9.5,(91,31,3),lining,1)
    for k in sides:
        for i in (-1,1):
            button('Seat bolt',p+X*40*k+Y*10*i+11*Z,2.15,1.6,gold,Z,8)
    return p+11*Z


def heron():
    # A heron stands in the slot between the meter and the carrier lamp.
    # The long, undulating neck and the two-part bill turn as one.
    grey=finish('Slate wing','4c7380')
    plume=finish('Blue primary','243b52')
    p=bridge(1,midnight)
    footfall(p,8,9,18,'Heron sole',walnut)
    for k in sides:
        foot=p+k*8*X
        for i in (-1,0,1):
            curve('Long toe',foot,[(0,0,5),(i*3,-5,4),(i*5,-11,2),(i*6,-15,1.4)],
                  [2.4,2,1.8,.69],gold)
        knee=foot+Z*24+Y*4+k*2*X
        sweep('Reed shank',[foot+Z*3,knee,foot-2*Y+Z*49],[2.3,2,3.6],copper,10)
        button('Ankle band',foot+Z*9+Y*1,3.5,5,brass,Z,10)
        orb('Joint',knee,(3.7,3.2,3.5),brass)
        stud(knee+3*N,2.8)
    orb('Body',p+Z*64+Y*2,(21,20,27),grey,20,12)
    orb('Shirtfront',p-9*Y+Z*64,(16,14,26),milk,20,12)
    for k in sides:
        root=p+17*k*X+Z*73
        orb('Folded wing',root,(9,16,17),grey,16,9,.2)
        for i in range(5):
            a=root+k*(i-2)*1.2*X+Y*(i*6-12)
            sweep('Wing quill',[a,a+X*k*3+2*Y-12*Z,a+Y*11-Z*(30+i*2)],
                  [4.5,5.2,.48],(silver,grey,peacock,midnight,plume)[i],9)
        curve('Breast scallop',p,[(k*12,-18,80),(k*12,-20,66),(k*6,-23,58),(0,-23,54)],1.1,gold)
    stud(p+Z*54-23*Y,5,teal)
    button('Velvet collar',p+Z*83-3*Y,16,8,wax,Z)
    button('Collar cord',p+Z*86-3*Y,16,2,gold,Z)
    joint('neck',p+Z*82-3*Y)
    curve('Long neck',p,[(0,-5,78),(5,-9,90),(6,-11,98),(4,-11,103),
          (-6,-6,107),(-10,-4,112),(-9,-6,118),(-4,-8,122),(5,-9,124)],
          [13,12,10,9,8,8,9,10,11],milk,15)
    for i in range(3):
        curve('Hackle',p,[(4-i*2,-15,97),(5-i*3,-20,89),(i*5-4,-22,70-i*4)],[2.5,3.1,.45],ivory)
    h=p+Z*121-Y*11+X*5
    orb('Head',h,(20,15,15),milk,22,13)
    curve('Dark supercilium',h,[(-34,7,-7),(-20,0,4),(-8,-14,6),(8,-14,8),(14,-12,5)],
          [.35,3,4.4,4.5,2.1],plume,12)
    for i in range(3):
        curve('Streaming crest',h,[(-9,4,7),(-21,7,4),(-32,10,2-i*4),(-45+i*5,10,6-i*6)],
              [3.8,3.5,2.8,.38],(midnight,grey,silver)[i])
    eye(h+N*14+6*X,6.1,1,gold)
    tip=h+X*16+7*N-3*U
    relief('Upper mandible',tip,[(-2,6),(14,4),(43,-6),(9,-2),(-3,0)],10,gold,.9)
    relief('Lower mandible',tip,[(-2,-1),(9,-3),(40,-6),(7,-8),(-4,-5)],8,copper,.8)
    fillet('Bill line',tip+5.3*N,(0,-.6),(31,-5.2),.69,walnut)
    button('Nostril',tip+N*5.4+X*6+2*U,1.35,.8,ink,N,8)
    crown=h+10*U-X*4+N*3
    turn('Scarlet fez',crown,[(17,0),(19,3),(15,13),(14,15)],wax,20,U)
    button('Gilt braid',crown+U*3,19.5,2.5,gold,U)
    stud(crown+N*17+7*U,4.5)
    curve('Tassel',crown,[(0,4,14),(-11,3,14),(-20,2,11),(-22,-1,4)],1.75,amber)
    program({'Stand':{'neck':[(0,2,6),(0,0,0)]},'Inspect':{'neck':[(7,12,10),(3,8,8)]}})


def mouse():
    fur=finish('Penny fur','c57242')
    rose=finish('Shell pink','f49370')
    p=12*X-82*Y
    footfall(p,10,13,20,'Mouse sole')
    for k in sides:
        orb('Hind paw',p+k*10*X+Z*6,(6.6,10,5),fur)
        orb('Haunch',p+X*k*12+Y*2+Z*15,(8,12,12),fur)
        for i in (-1,0,1):
            orb('Hind toe',p+k*10*X+Z*4-8*Y+X*i*3,(1.6,3,1.7),parchment,8,6)
    curve('Tail',p,[(0,12,12),(15,19,7),(27,17,5),(37,14,12),(40,13,25),
          (36,10,31),(30,6,30),(28,5,26),(31,3,24)],[3,3,2.6,2.4,2.2,2,1.7,1.3,.65],rose,10)
    orb('Postal coat',p+Z*25,(17,15,20),peacock,20)
    curve('Courier strap',p,[(9,-8,40),(5,-14,34),(-6,-16,25),(-15,-10,17)],2.9,walnut)
    satchel=p+11*X-13*Y+Z*19
    box('Courier satchel',satchel,(22,9,17),walnut,2.4)
    box('Oiled flap',satchel+4*Z-4*Y,(22,4,9),copper,1.6)
    for k in sides:
        tab=satchel+5*k*X-7*Y
        box('Keeper',tab,(4,2,14),walnut,.7)
        box('Buckle',tab-1.4*Y,(6,2,6),gold,.7)
        box('Keeper slot',tab-2.3*Y,(3,1,3),ink,.5)
    orb('Sleeve',p+X*13+Z*28,(6,8,11),teal)
    palm(p+19*X-7*Y+Z*21,fur,5)
    button('Collar',p+Z*37,15,6,silk,Z)
    joint('ears',p+Z*37)
    h=p+Z*50-2*Y
    orb('Head',h,(18,16,17),fur,22,14)
    for k in sides:
        ear=h+17*k*X+U*12-2*N
        orb('Ear',ear,(12,7,13),fur,16,10)
        button('Lining',ear+N*5,9,3,rose,N,18)
        arc('Ear roll',ear+N*6,9,9,1.5,copper,steps=18)
        eye(h+X*(k*8-2)+N*13+U*1,4.9,-1,midnight)
        orb('Cream muzzle',h+X*(k*5-4)+N*16-6*U,(7,6,5.5),ivory)
        for j in range(3):
            start=h+X*(k*8-4)+N*21-6*U
            sweep('Whisker',[start,start+X*k*8+U*(j-1)*2,
                   start+X*k*(19+j*2)+U*(j-1)*5],[.64,.56,.2],milk,5)
    orb('Nose',h-5*X+21*N-3*U,(4,4,3.3),ink)
    orb('Highlight',h-6*X+24*N-2*U,(1,1,1),milk,8,6)
    for k in sides:
        box('Incisor',h+X*(k*1.9-4)+20*N-11*U,(3,3,5),milk,.5)
    joint('letter',p-14*X+Z*31)
    a=p-X*14+Z*30
    corner=a-11*X-12*Y
    sweep('Raised sleeve',[a,corner],[6,4.7],teal,12)
    button('Cuff',corner,5.4,3,gold,corner-a)
    palm(corner-2*X-4*Y,fur,5)
    q=corner+2*X+N*10+3*U
    relief('Folded slip',q,[(-12,7),(12,7),(12,-7),(-12,-7)],3,ivory,.7)
    for k in sides:
        fillet('Crease',q+1.7*N,(k*12,7),(0,-1),.78,brass)
    button('Letter seal',q+2*N,3,1.5,wax)
    program({'Stand':{'ears':[(0,-5,0),(0,0,0)]},
             'Present':{'ears':[(1,-3,-16),(1,-2,-9)],'letter':[(0,38,0),(0,28,0)]}})


def drummer():
    # A clockwork percussionist at the apron of the press.
    p=footboard(38,3,20,57,teal)
    footfall(p,19,16,23,'Brass sole')
    for k in sides:
        foot=p+19*k*X
        box('Boot case',foot+Z*7,(16,22,9),teal,3)
        box('Toe steel',foot-Y*7+7*Z,(17,8,8),gold,2)
        turn('Piston',foot,[(6,9),(7,12),(4,14),(4,28),(6,31)],silver,10)
        for z in (13,24):
            button('Grease collar',foot+Z*z,6,4,brass,Z)
        stud(foot-5*Y+Z*21,4.2)
    turn('Cuirass',p,[(19,28),(18,35),(23,57),(20,63),(9,66)],peacock,14,depth=.67)
    button('Join',p+Z*65,10,8,brass,Z)
    for k in sides:
        shoulder=p+22*X*k+55*Z
        orb('Shoulder',shoulder,(8,10,8),iron)
        stud(shoulder+6*N,5,amber)
        sweep('Drum harness',[shoulder-8*Y,p-Y*16+Z*38+X*10*k],2.5,walnut)
        sweep('Bent pipe',[shoulder,shoulder+X*k*9-6*Y-6*Z,shoulder+X*k*7-15*Y-13*Z],
              4.3,peacock,9)
        button('Elbow joint',shoulder+X*k*7-15*Y-13*Z,6,10,brass,X)
    q=p+Z*43-Y*23
    turn('Drum shell',q,[(19,-12),(22,-10),(22,10),(19,12)],wax,22)
    for k in sides:
        button('Brass hoop',q+Z*11*k,23,3,gold,Z,22)
        button('Drumhead',q+Z*13*k,20,2,ivory,Z,22)
    for i in range(14):
        t=i*pi/7
        a=q+22*(X*cos(t)+Y*sin(t))+Z*11
        b=q+22*(X*cos(t+pi/14)+Y*sin(t+pi/14))-Z*11
        sweep('Tension cord',[a,b],.82,gold,5)
        orb('Tension lug',a,(1.5,)*3,silver,6,5)
    joint('head',p+Z*65)
    h=p+Z*81
    box('Caster head',h,(39,29,30),peacock,6)
    for k in sides:
        button('Escapement',h+k*20*X,8,6,brass,X,12)
        button('Spindle',h+k*24*X,5,3,gold,X,8)
    mask=h+N*15
    relief('Face gasket',mask,[(-17,9),(-11,13),(11,13),(17,9),(17,-6),(10,-11),(-10,-11),(-17,-6)],
           5,midnight,1.4)
    for k in sides:
        ring=mask+8*k*X+3*U+N*3
        button('Eye socket',ring,6,4,gold)
        button('Eye bezel',ring+N*2,5,3,iron)
        button('Eye light',ring+N*4,3.2,1.6,mint)
        button('Eye glint',ring+N*5+U,1.5,1,wick)
    for i in range(-2,3):
        fillet('Whistle grille',mask+N*3,(i*2.7,-5),(i*2.7,-8),.73,amber)
    hat=h+U*14+N*4
    turn('Shako',hat,[(18,0),(20,16),(18,20)],wax,20,U)
    for z in (0,17):
        button('Shako binding',hat+z*U,20,2.7,gold,U,22)
    for i in range(-3,4):
        fillet('Braid',hat+N*(18.75-.5*i*i),(i*5,1),(i*5.5,17),.98,amber)
    stud(hat+N*19+U*9,5.5,sky)
    curve('Plume',hat,[(-7,8,16),(-10,8,22),(-15,8,26),(-22,8,28),(-30,8,25)],
          [1.7,4.3,4.7,3.6,.38],silk)
    for k,arm in zip(sides,['left','right']):
        elbow=p+k*29*X-15*Y+42*Z
        joint(arm,elbow)
        hand=elbow+X*k*2-8*Y+13*Z
        sweep('Forearm',[elbow,hand],[4,3.6],iron,9)
        button('Wrist',hand,5,8,brass,X)
        end=hand-15*k*X-Y*(7+k*4)+26*Z
        sweep('Drumstick',[hand+(hand-end)*.33,end],1.55,ivory,8)
        orb('Felt tip',end,(3.4,)*3,silk)
    program({'Stand':{'head':[(1,4,6),(0,0,0)]},
             'Count':{'left':[(4,43,0),(0,-14,0)],'right':[(0,5,0),(4,-43,0)],
                      'head':[(2,-4,2),(1,5,5)]}})


def tailor():
    skin=finish('Cinnamon','ba643f',.05,.64)
    curls=finish('Pearl curls','a9b6ac')
    garnet=finish('Wine velvet','861934')
    p=bridge(1,garnet)
    footfall(p,10,13,21,'Dress sole')
    for k in sides:
        heel=p+10*k*X
        orb('Polished shoe',heel-Y*3+Z*6,(6.8,10,6),midnight)
        stud(heel-Y*11+Z*8,3)
        button('Gaiter',heel+Z*17,5,21,midnight,Z)
        button('Gaiter fold',heel+Z*16,6,4,silver,Z)
        button('Trouser leg',heel+Z*29-Y*1,6,20,peacock,Z)
    turn('Piped tailcoat',p,[(23,26),(24,31),(14,48),(20,62),(21,65),(13,69)],garnet,22,depth=.65)
    turn('Hem',p,[(24,27),(24.5,29)],gold,22,depth=.65)
    curve('Front binding',p,[(-1,-15,28),(2,-10,45),(0,-14,61)],1,gold)
    for i in range(4):
        stud(p+Z*(36+6*i)+5*X-Y*(11+abs(2-i)),1.75)
    button('Wing collar',p+Z*68,12,7,ivory,Z)
    for k in sides:
        orb('Silk bow',p+Z*65-16*Y+6*k*X,(6.5,4,5),ivory,12,8,0,k*-.36)
        shoulder=p+17*k*X+61*Z
        orb('Shoulder',shoulder,(7,8,9),garnet)
        elbow=shoulder+6*k*X-6*Y-15*Z
        sweep('Tapered sleeve',[shoulder,elbow],[7,5],garnet,12)
        orb('Elbow patch',elbow,(5.8,6,6),walnut)
        stud(elbow+5*N,2.6)
        if k<0:
            hand=elbow+4*X-13*Y-2*Z
            sweep('Folded arm',[elbow,hand],[5,4],garnet,10)
            button('Folded cuff',hand,5.2,5,ivory,hand-elbow)
            palm(hand+3*N,skin,4.5)
            # A curled hem sample, with a real cut edge and a line of stitches.
            roll=hand+14*X+N*6
            turn('Cloth sample',roll,[(4,-16),(4,15),(3.5,16)],teal,14,X)
            button('Bobbin',roll+X*16,3.7,2,gold,X)
            relief('Linen',roll+N*3,[(-14,2),(13,2),(13,-12),(9,-17),(-14,-17)],2.6,milk)
            for j in range(6):
                fillet('Basting',roll+N*4.6,(-12+4*j,-13),(-10+4*j,-13),.63,wax)
    stud(p+Z*66-20*Y,3.7,peacock)
    joint('face',p+Z*69)
    h=p+Z*84-Y
    orb('Face',h,(16,15,17),skin,20,12)
    for k in sides:
        orb('Ear',h+17*k*X,(3.6,4,5),skin)
        for j in range(3):
            orb('Pin curl',h+k*15*X+U*(8-j*4)-N*j*2,(5,7,6),curls)
        stud(h+18*k*X+3*N-4*U,2.3,amber)
    f=h+N*14
    orb('Nose',f+4*N-2*U,(3.5,4,3.8),skin)
    for k in sides:
        a=f+k*7*X+U
        eye(a,4.15,1,ivory)
        arc('Pince-nez',a+N*6-U,6,5.7,.9,gold,steps=15)
        fillet('Brow',a+3*N,(-4,6-k),(4,6+k),1.2,midnight)
    arc('Smile',f+2*N-4*U,5,3,.9,walnut,pi,2*pi,steps=10)
    fillet('Bridge',f+6*N,(-2,0),(2,0),.92,gold)
    # A proper bowler with a rolled brim and a pair of pearl hatpins.
    a=h+13*U+2*N
    turn('Felt bowler',a,[(17,0),(18,4),(17,11),(15,14),(11,17),(4,18)],midnight,22,U)
    button('Brim',a,22,3,teal,U)
    button('Ribbon',a+4*U,18.4,4,peacock,U)
    button('Bound edge',a+7*U,18.5,1.6,gold,U)
    for j in range(2):
        end=a-19*X+U*(17+j*4)+N*(4+3*j)
        sweep('Hatpin',[a-X*13,end],.65,brass)
        orb('Pearl',end,(2.4,)*3,milk,9,7)
    elbow=p+23*X-6*Y+46*Z
    joint('tape',elbow)
    hand=elbow+X*7-15*Y+8*Z
    sweep('Measuring arm',[elbow,hand],[5.3,4.7],garnet)
    button('French cuff',hand,5,6,ivory,hand-elbow)
    palm(hand+N*3,skin,4.6)
    a=hand+N*8
    relief('Measuring tape',a,[(-3,21),(3,21),(3,-22),(-3,-22)],2,parchment)
    for j in range(11):
        fillet('Tape graduation',a+N*1.3,(-3,j*4-20),(1 if j%2 else -.75,j*4-20),.56,walnut)
    arc('Tape loop',a+U*24,3.2,4.7,1.15,gold,steps=14)
    sweep('Thread',[a+U*24,a+6*X+U*27,a+11*X+U*21,a+14*X+U*9,a+10*X-7*U],
          [.95,.94,.93,.78,.3],silk)
    program({'Stand':{'face':[(3,-3,4),(0,0,0)]},
             'Measure':{'face':[(7,3,9),(6,5,6)],'tape':[(2,-18,3),(10,-43,-6)]}})


def smith():
    skin=finish('Bronze skin','925338',.04,.6)
    beard=finish('Burnt umber','492637')
    nut=finish('Beard highlight','874328')
    apron=finish('Oxblood apron','863722')
    p=bridge(0,midnight)
    footfall(p,12,17,24,'Clog sole')
    for k in sides:
        foot=p+12*k*X
        box('Work clog',foot+Z*8,(17,24,12),walnut,3)
        box('Toe cap',foot-8*Y+Z*7,(18,10,9),iron,2.6)
        button('Rolled leg',foot+Z*21,8,20,midnight,Z)
        button('Turnup',foot+Z*16,9,5,teal,Z)
        stud(foot+Z*17-9*Y,2.4)
    turn('Tunic',p,[(22,23),(26,28),(28,51),(26,58),(16,61)],teal,20,depth=.7)
    box('Apron',p+Z*39-Y*17,(40,7,34),apron,4)
    box('Belt',p+Z*31-Y*20,(46,4,7),walnut,1.5)
    box('Belt frame',p+Z*31-Y*23,(14,3,9),gold,1.6)
    box('Tongue',p+Z*31-Y*25,(8,2,5),walnut,.8)
    for k in sides:
        a=p+X*k*15
        sweep('Apron strap',[a+Z*47-Y*20,a+Z*62-Y*7,a+Z*56+Y*8],2.3,brass)
        stud(a+Z*49-Y*20,3)
        shoulder=p+X*k*24+Z*51
        elbow=shoulder+X*k*6-Y*5-Z*13
        orb('Stout biceps',shoulder,(10,10,12),skin)
        button('Sleeve',shoulder+6*Z,11,9,teal,Z)
        button('Cuff',shoulder+2*Z,11.6,3,ivory,Z)
        orb('Elbow',elbow,(8,9,9),skin)
        if k<0:
            hand=elbow+3*X-14*Y-3*Z
            sweep('Bracer',[elbow,hand],[7,8],walnut,12)
            palm(hand,copper,7.5)
            block=hand+N*9+U
            box('Tail die',block,(20,7,17),iron,2,-.51)
            for i in range(4):
                fillet('Die groove',block+N*4,(4*i-6,-5),(4*i-6,5),1.1,silver)
    joint('goggles',p+Z*62)
    h=p+Z*75
    orb('Face',h,(21,19,19),skin,20,12)
    f=h+16*N
    orb('Chin beard',f-12*U-N*5,(19,16,15),beard,16,12)
    for k in sides:
        orb('Ear',h+21*X*k,(4,6,7),skin)
        stud(h+21*X*k+4*N-3*U,2.7,gold)
        for j in range(3):
            a=f+k*X*(5+5*j)-U*12+N*(8-2*j)
            sweep('Beard curl',[a,a-9*U-X*k*2,a-U*(16-j*2)-X*k*5],
                  [5,4,.6],(nut,beard,nut)[j],8)
        sweep('Moustache',[f+N*9-7*U+2*X*k,f+N*11-8*U+10*X*k,
              f+N*8-6*U+16*X*k,f+N*5-3*U+19*X*k],[4,4.7,3,.65],copper,9)
    orb('Nose',f+N*7-4*U,(6.3,6,5.5),skin)
    fillet('Goggle bar',f+N*4,(-12,3),(12,3),2.9,iron)
    for k in sides:
        a=f+9.5*k*X+3*U+N*3
        button('Goggle socket',a,10,9,iron)
        button('Goggle rim',a+4*N,9,4,gold)
        button('Green lens',a+6.4*N,7,2,teal)
        arc('Glass reflection',a+8*N,5.3,5.3,1,mint,.15*pi,.78*pi,steps=10)
        fillet('Reflection',a+8*N,(-3,-2),(1,2),1.2,milk)
    hardhat=h+U*9+N*2
    turn('Hard hat',hardhat,[(21,0),(22,6),(19,14),(15,18),(8,21),(2,21)],copper,20,U)
    button('Helmet lip',hardhat,25,4,gold,U,24)
    for k in (-1,0,1):
        a=hardhat+X*9*k
        sweep('Raised rib',[a+N*20+U*2,a+U*11+N*17,a+U*17+N*12,a+U*(22-3*abs(k)),a+U*16-N*12],
              2.7 if not k else 1.3,gold,10)
    elbow=p+30*X-Y*5+Z*38
    joint('mallet',elbow)
    hand=elbow+4*X-15*Y+6*Z
    sweep('Bracer',[elbow,hand],[7,7.5],walnut,12)
    button('Cuff',hand,8.7,6,brass,hand-elbow)
    palm(hand-3*Y,copper,7)
    a=hand+N*4
    d=U*.94+X*.33
    b=a+26*d
    sweep('Die mallet',[a-12*d,b],2.4,walnut,9)
    for t in (-10,9,18):
        button('Handle band',a+d*t,3.2,3,gold,d,10)
    box('Mallet head',b,(24,13,12),iron,2.5,-.36,.28)
    for k in sides:
        box('Mallet face',b+11*k*(X*.96-U*.28),(4,14,13),silver,1.3,-.36,.28)
    stud(b+7*N,3.6,brass)
    program({'Stand':{'goggles':[(0,0,-4),(0,0,0)]},
             'Compare':{'goggles':[(11,-6,-14),(8,-4,-9)],
                        'mallet':[(-8,-15,0),(9,31,-7)]}})


def bellringer():
    # The reserve mark is in the travelling lane. Mount the keeper on the
    # brass counter between the two letter bells and the envelope instead.
    skin=finish('Hazel','c77e51',.03,.56)
    hair=finish('Chestnut','602941')
    cap=finish('Red velvet','b73929')
    p=V((297,106,80))
    footfall(p,11,14,22,'Bell sole')
    for k in sides:
        foot=p+11*k*X
        box('Boot',foot+6*Z,(14,20,9),walnut,3)
        orb('Rolled toe',foot-7*Y+6*Z,(7.8,7.6,5),midnight)
        turn('Boot shaft',foot,[(6,7),(6,14),(8,19),(7,25)],iron,12)
        button('Boot trim',foot+17*Z,8.3,2.5,gold,Z)
        stud(foot+13*Z-7*Y,2.5,gold)
    turn('Bell skirt',p,[(26,19),(28,22),(25,24),(17,34),(15,39)],peacock,22,depth=.65)
    turn('Skirt piping',p,[(27,20),(28,22),(28,23)],gold,22,depth=.65)
    turn('Waistcoat',p,[(15,34),(18,44),(20,50),(13,56)],teal,20,depth=.8)
    button('Plaited belt',p+35*Z,16,5,walnut,Z)
    stud(p-16*Y+35*Z,4.5)
    for j in range(3):
        stud(p-14*Y+Z*(40+j*4),1.65,gold)
    for k in sides:
        shoulder=p+18*k*X+Z*49
        orb('Sleeve',shoulder,(8,9,9),cap)
        button('Shoulder braid',shoulder-4*Z,8.5,2,gold,Z,14)
        elbow=shoulder+6*k*X-6*Y-10*Z
        sweep('Arm',[shoulder,elbow],[6,5],skin)
        orb('Elbow',elbow,(5,5,5),skin)
        if k<0:
            hand=elbow-9*Y+3*Z
            button('Armlet',hand+3*Y,5.4,4,brass,Y)
            palm(hand,skin,5)
            for j in range(5):
                a=hand+6*N
                arc('Bell rope',a,5+j*2,9+j*2,.98,gold if j%2 else parchment,
                    .57*pi,2.38*pi,steps=19)
    button('Neckerchief',p+54*Z,13,5,silk,Z)
    joint('cap',p+54*Z)
    h=p+68*Z+Y
    orb('Head',h,(17,16,16),skin,21,11)
    f=h+14*N
    for k in sides:
        for i in range(5):
            a=h+k*X*(14+i)+U*(6-5*i)-3*N
            orb('Chestnut braid',a,(5,7,6),hair,10,8)
        stud(a+N*4,3.7,gold)
        orb('Ear',h+17*k*X+6*N,(4,4,5),skin)
        arc('Earring',h+17*k*X+9*N-6*U,2.8,4,.9,gold,steps=12)
        eye(f+k*7*X+2*U,4.6,-1,ivory)
        fillet('Brow',f+k*7*X+4*N,(-4,8+k),(4,8-k),.96,walnut)
    orb('Nose',f+3*N-2*U,(2.8,3.5,3.2),skin)
    arc('Smile',f+N-4*U,5,3,1,walnut,pi,2*pi,steps=11)
    a=h+U*12
    turn('Cap band',a,[(19,0),(21,4),(18,9)],cap,22,U)
    button('Cap cord',a+3*U,21,2.2,gold,U)
    curve('Falling point',a,[(0,4,8),(1,6,13),(7,9,17),(15,10,20),(24,11,24)],
          [18,15,11,6,.5],cap,15)
    stud(a+16*N+6*U,4.5,sky)
    bell=p+X*24-6*Y+Z*39
    joint('chime',bell)
    hand=bell+11*X-10*Y+9*Z
    sweep('Right arm',[bell,hand],[5,4],skin)
    button('Bangle',hand,5.5,4,gold,hand-bell)
    palm(hand+N*4,skin,4.8)
    q=hand+N*7-U*19
    button('Handgrip',q+20*U,2.2,16,walnut,U)
    orb('Finial',q+27*U,(3.2,)*3,amber,10,7)
    turn('Handbell',q,[(12,-2),(12,1),(9,3),(7,7),(6,12),(4,14),(2,15)],gold,18,U)
    button('Lip',q-U,13,2,amber,U)
    button('Mouth',q-U*2,10,1,walnut,U)
    orb('Clapper',q-4*U,(3.6,)*3,brass)
    program({'Stand':{'cap':[(0,-2,-9),(0,0,0)]},
             'Ring':{'chime':[(0,-47,-12),(7,-24,-11)],'cap':[(0,7,16),(0,4,10)]}})


def otter():
    # A padded footrest for the dock reader. The mooring mark sits 22
    # units over the edge of the jetty. The supports return to dry oak.
    fur=finish('River chestnut','995232')
    coat=finish('Otter guard hairs','68322b')
    cream=finish('Oatmeal','f2c189')
    p=footboard(-49,-34,75,41,peacock,-22)
    footfall(p,12,13,18,'Otter heel',walnut)
    for k in sides:
        a=p+X*k*12
        orb('Webbed paw',a-4*Y+5*Z,(7,9,4.1),fur)
        for j in (-1,0,1):
            orb('Digit',a+3.5*j*X-10*Y+4*Z,(2,3,2.2),cream,8,6)
        orb('Hip',a+8*Y+13*Z,(9,9,12),coat)
    orb('Body',p+Z*27+Y*5,(18,17,23),fur,18,12)
    orb('Bib',p+Z*30-4*Y,(14,14,20),cream,16,10)
    curve('Swimming tail',p,[(8,14,16),(21,9,13),(28,1,9),(29,-7,5),(26,-15,5),
          (23,-18,7)],[8,6,4.8,3.8,2.4,.7],coat,12)
    collar=p+Z*43
    button('Neck wrap',collar,17,6,teal,Z,18)
    button('Braid',collar+1.8*Z,17.5,1.3,gold,Z,18)
    for k in sides:
        a=p+X*k*15+Z*35
        orb('Elbow',a,(6,7,7),coat)
        sweep('Foreleg',[a,a+X*k*4-Y*9-U*8],[5.5,5],fur,10)
    joint('reader',p+Z*42)
    h=p+57*Z+Y
    f=h+N*15
    orb('Otter head',h,(20,16,16),fur,20,13)
    for k in sides:
        a=h+17*k*X+10*U
        orb('Round ear',a,(6,5,6),coat)
        button('Ear cup',a+4*N,3.7,2,copper,N,12)
        eye(f+9*k*X+1.7*U,4.6,1,coat)
        orb('Muzzle',f+6*k*X+4*N-5*U,(8.8,7,6.3),cream)
        a=f+N*8-7*U+11*k*X
        for i in range(3):
            d=i-1
            sweep('Whisker',[a+U*d*2,a+k*X*10+U*d*3,a+k*X*(23-abs(d)*4)+U*d*6-U],
                  [.68,.52,.25],ivory,6)
        for j in (-1,0,1):
            button('Whisker root',f+N*11-5*U+X*k*(8+j*2),.6,.8,coat,N,7)
        arc('Cheek',f+N*11+X*k*4-6*U,4,2.8,.8,walnut,pi,2*pi,steps=8)
    orb('Wet nose',f+8*N-U*2,(5,4,3.3),ink)
    orb('Nose light',f+11*N-2*X-U,(1.3,)*3,milk,7,6)
    joint('book',p-Y*11+Z*26)
    b=p+29*Z-21*Y
    for k in sides:
        hand=b+k*19*X
        palm(hand,fur,4.6)
        q=b+10*k*X
        box('Waxed binding',q,(21,5,22),midnight,1.6,-.46,k*-.11)
        box('Page block',q+N*2,(19,4,20),parchment,1.2,-.46,k*-.11)
        box('Open leaf',q+N*4,(17.5,1.5,18),ivory,.6,-.46,k*-.11)
        for j in range(-2,2):
            fillet('Index lines',q+N*5,(-6,3*j),((j+9)%3+3,3*j+k),.64,walnut)
        fillet('Heading',q+N*5,(-6,6),(4,6),1,wax)
    box('Book spine',b+4*N,(3,3,21),copper,1,-.5)
    fillet('Ribbon',b+N*6,(1,-4),(1,-14),1,silk)
    program({'Stand':{'reader':[(0,-3,7),(0,0,0)]},
             'Consult':{'reader':[(12,-6,5),(9,2,-7)],'book':[(-10,5,0),(-8,1,0)]}})


performances = {
    'CH06': heron, 'CH07': mouse, 'CH08': drummer, 'CH09': tailor,
    'CH10': smith, 'CH11': bellringer, 'CH12': otter,
}
