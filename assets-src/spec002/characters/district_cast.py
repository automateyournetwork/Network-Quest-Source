# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The moorings, enamel yard, crossing and court, in 60 units per metre.

Use after cast.begin. The survey pins stay fixed. The local foot marks
move the new performers clear of the travellers and the station fittings.
"""
import cast
from cast import (V, X, Y, Z, U, N, sides, sin, cos, pi, radians, orb, turn, relief,
                  eye, joint, box, patch, sweep, arc, button, finish, program,
                  ink, midnight, iron, brass, gold, walnut, teal, peacock, silver,
                  milk, amber, wick, wax, silk, mint, ivory, parchment, sky, copper)
from workshop_cast import curve, fillet, stud, palm, footfall


def mark(x, y, z=0):
    """Room coordinates on the deck or a measured bearing face."""
    return V((x-600, y, z)) - cast.base*60


def diamond(name, p, size, material):
    relief(name, p, [(-size,0),(0,1.13*size),(size,0),(0,-1.13*size)], 2, material, .6)


def lamplighter():
    # A three-quarter turn to the moorings. The light stays on even when
    # the ARP request has had no answer. The lantern swings from its bow.
    p = mark(921,-89)
    skin = finish('Sun warmed cheek','c06a45',.04,.62)
    hood = finish('Weatherproof canvas','913b28')
    lining = finish('Russet lining','cf5429')
    curl = finish('Black curls','301a27')
    footfall(p,11,14,25,'Lamp sole')
    for k in sides:
        a=p+k*11*X
        box('Balmoral',a+Z*7,(14,25,11),walnut,3)
        orb('Toe',a-10*Y+6*Z,(7.4,7.5,5.3),midnight)
        turn('Gum boot',a,[(7,6),(6,16),(8,23),(7,29)],midnight,12)
        button('Rolled top',a+24*Z,8.2,5,brass,Z,12)
        stud(a+21*Z-7*Y,2.6)
        button('Breeches',a+32*Z,7.5,16,iron,Z,12)
    turn('Oilskin',p,[(23,29),(24,32),(17,49),(21,69),(13,74)],peacock,20,depth=.76)
    turn('Bound hem',p,[(24,30),(24.5,33)],gold,20,depth=.77)
    button('Belt',p+45*Z,19,6,walnut,Z)
    box('Buckle',p+45*Z-19*Y,(12,3,7),gold,1)
    box('Leather',p+45*Z-21*Y,(7,1,4),walnut,.4)
    for i in range(3):
        stud(p+(53+i*6)*Z-15*Y,2.4,amber)
    # Wick scissors and a rolled spare in a belt pouch.
    a=p+15*X+42*Z-14*Y
    box('Wick pouch',a,(16,8,17),walnut,2.2)
    box('Welt',a+6*Z-4*Y,(17,3,4),copper,.8)
    button('Taper',a+6*Z+4*X,2.8,16,ivory,Z,10)
    for k in sides:
        arc('Scissor ring',a+11*U-3*X+k*3*X,3,3,.9,gold,steps=12)
        sweep('Blade',[a+11*U-3*X+k*3*X,a+2*U-X],.9,gold)
    turn('Shoulder mantle',p,[(28,61),(27,65),(15,76),(13,77)],hood,22,depth=.79)
    turn('Piping',p,[(28.3,61),(28.5,63)],gold,20,depth=.79)
    stud(p+63*Z-22*Y,4.7,mint)
    for k in sides:
        shoulder=p+20*k*X+61*Z
        elbow=shoulder+7*k*X-7*Y-13*Z
        sweep('Sleeve',[shoulder,elbow],[8,6.2],teal,12)
        orb('Elbow patch',elbow,(6.8,7,6.8),iron)
        stud(elbow+6*N,2.6)
        if k>0:
            hand=elbow+3*X-16*Y+9*Z
            sweep('Bracer',[elbow,hand],[6.2,4.5],hood,10)
            button('Band',hand,5.8,4,gold,hand-elbow)
            palm(hand+5*N,skin,5)
    joint('hood',p+Z*73)
    h=p+Z*91
    orb('Southerly hood',h,(24,21,24),hood,20,13)
    f=h+13*N-2*X
    orb('Face',f,(16,14,17),skin,20,13)
    arc('Lined opening',f+4*N,18,20,4.6,lining,steps=26)
    arc('Stitched edge',f+7*N,18.5,20,1,gold,steps=28)
    for k in sides:
        orb('Side curl',f+k*14*X+6*N+6*U,(4,6,8),curl,12)
        a=f+k*7*X+N*12
        eye(a,4.3,-1,ivory)
        fillet('Brow',a+N*4,(-4,6.7+k),(3,6-k),1.2,curl)
    orb('Nose',f+16*N-2*U-X,(3.4,3.8,3.4),skin)
    arc('Pursed lips',f+14*N-8*U,3,1,.92,walnut,.07*pi,.95*pi,steps=8)
    for i in range(5):
        orb('Forelock',f+(i-2)*6*X+10*N+U*(12+sin(1.8*i)*1.8),(5.2,6,5),curl,11,8)
    peak=h+16*U+10*N
    sweep('Rain peak',[peak-23*X,peak-14*X+11*N+3*U,peak+15*N+6*U,
          peak+14*X+11*N+3*U,peak+23*X],[2.8,5,5,5,2.8],hood,11)
    sweep('Peak binding',[peak-21*X+4*N,peak-14*X+15*N+3*U,peak+19*N+6*U,
          peak+14*X+15*N+3*U,peak+21*X+4*N],1.7,gold)
    a=h-2*X+25*U
    curve('Hood tip',a,[(0,0,-10),(6,1,-3),(14,0,1),(22,-2,0),(27,-4,-5)],
          [14,10,7,4,1.6],hood,12)
    orb('Brass tassel',a+27*X-5*Z-4*Y,(3.8,)*3,amber)
    elbow=p-27*X+48*Z-7*Y
    joint('raise',elbow)
    hand=elbow-16*X-18*Y+15*Z
    sweep('Turned cuff',[elbow,hand],[6,5],hood,12)
    button('Gauntlet',hand,6.4,5,gold,hand-elbow)
    palm(hand+N*4,skin,5.6)
    q=hand+6*N-29*U
    arc('Lantern bow',q+16*U,9,12,1.6,brass,-.11*pi,1.11*pi,steps=16)
    turn('Cowl',q,[(13,10),(13,13),(6,16),(5,19)],iron,16,U)
    turn('Honey glass',q,[(9,-11),(11,-7),(11,8),(9,12)],amber,14,U)
    turn('Bright centre',q+10*N,[(4,-10),(6,-3),(4,9)],wick,10,U)
    for k in sides:
        button('Lipped rim',q+11*k*U,13,3.8,gold,U,16)
        fillet('Wire guard',q+N*9,(k*8,-11),(k*8,11),1.1,walnut)
    button('Oil well',q-15*U,10,5,midnight,U)
    program({'Stand':{'hood':[(1,-4,-7),(0,0,0)]},
             'Raise':{'raise':[(-13,29,-7),(-9,19,-3)],'hood':[(-4,-6,-17),(-3,-3,-11)]}})


def dyer():
    # A broad apron, enamel sample and soft, pleated cap identify the
    # maker. Only the numbered plates on the actual vats indicate a VLAN.
    p=mark(168,77)
    woad=finish('Glazed woad','2577b7',.2,.24,.09)
    vermilion=finish('Tannery leather','b33e32')
    footfall(p,17,23,32,'Foundry shoe')
    for k in sides:
        a=p+17*k*X
        box('Last',a+9*Z,(23,31,13),copper,4)
        box('Polished spats',a+9*Z-11*Y,(24,14,13),gold,4)
        turn('Hydraulic leg',a,[(9,9),(10,14),(7,16),(7,32)],iron,12)
        button('Stocking cuff',a+17*Z,10,4,gold,Z,12)
        stud(a+22*Z-8*Y,4)
    turn('Barrel coat',p,[(32,23),(34,27),(27,62),(25,69),(14,72)],teal,22,depth=.8)
    turn('Brass skirt',p,[(34,24),(34.2,27)],gold,22,depth=.8)
    a=p+50*Z-25*Y
    relief('Leather bib',a,[(-22,-17),(-18,22),(16,22),(20,-17),(-5,-22),
            (1,-12)],4,vermilion,1)
    for i in (0,8):
        fillet('Apron seams',a+N*3,(-16,9-i),(6,1-i),1.3,gold)
    relief('Woad sash',a+4*N,[(9,22),(18,21),(24,-15),(14,-17)],3,woad)
    for k in sides:
        stud(a+16*k*X+19*U+6*N,3)
        b=p+27*k*X+58*Z
        elbow=b+k*9*X-10*Y-15*Z
        orb('Upper arm casting',b,(10,11,12),gold)
        sweep('Bicep tube',[b,elbow],[8,6.7],copper,11)
        button('Elbow bearing',elbow,9,11,iron,N)
        stud(elbow+N*6,4.1,mint)
        if k<0:
            hand=elbow+13*X-21*Y-6*Z
            sweep('Glove',[elbow,hand],[7,9],brass,12)
            button('Cuff',hand,10,5,gold,hand-elbow)
            palm(hand+5*N,gold,8)
            q=hand+12*N
            turn('Pigment pot',q,[(8,-8),(10,6),(9,10)],teal,16)
            button('Pot lip',q+10*Z,11,4,gold,Z)
            button('Pigment',q+12*Z,8,1,woad,Z)
            curve('Drip',q,[(-4,-6,12),(-4,-11,12),(-5,-11,8),(-5,-11,4)],[2,1.5,1,2],woad)
    button('Neck seal',p+73*Z,15,11,iron,Z)
    joint('visor',p+Z*72)
    h=p+Z*99
    turn('Brass kettle',h,[(17,-25),(30,-19),(34,-13),(37,16),(29,22)],gold,24,U)
    for k in sides:
        ear=h+36*k*X
        button('Ear cup',ear,10,9,copper,X)
        button('Earpiece',ear+5*k*X,7,4,iron,X)
        stud(ear+9*N,4)
    f=h+31*N
    box('Dark visor',f,(64,16,27),midnight,5,-.5)
    for k in sides:
        a=f+12*k*X+9*N
        arc('Smiling lamp',a-3*U,5,6,2.2,amber,.04*pi,.96*pi,steps=12)
        fillet('Cheek',a,(-5,-7),(3,-7),.95,copper)
    arc('Smile',h+29*N-16*U,6,3,1,walnut,pi,2*pi,steps=11)
    cap=h+U*18
    for i in range(7):
        a=cap+X*22*cos(i*2*pi/7)+N*21*sin(i*2*pi/7)+5*U
        orb('Gathered crown',a,(16,14,11),peacock,14)
    orb('Top knot',cap+11*U,(23,20,11),teal)
    button('Cap lining',cap,36,6,teal,U,24)
    button('Gilt peak',cap+N*7,37,3,gold,U,24)
    diamond('Badge',cap+42*N,9,gold)
    diamond('Blue enamel',cap+43.5*N,5,woad)
    elbow=p+36*X+43*Z-10*Y
    joint('brush',elbow)
    hand=elbow+X-22*Y+9*Z
    sweep('Paint arm',[elbow,hand],[7,6],brass,12)
    button('Free cuff',hand,8,6,gold,hand-elbow)
    palm(hand+N*5,gold,8)
    a=hand+8*N
    d=X*.67+U*.74
    sweep('Ash handle',[a-21*d,a+18*d],3.3,parchment)
    button('Ferrule',a+15*d,6.2,9,copper,d)
    button('Lip',a+19*d,6.6,2,gold,d)
    for j in range(-3,4):
        b=a+19*d+(X*.74-U*.67)*j*1.9
        c=b+18*d+(X*.74-U*.67)*j*.8
        sweep('Bristle',[b,c],[1.4,1.75],parchment,6)
        sweep('Blue tip',[c-d*(5+2*sin(j)),c+1.5*d],1.9,woad,6)
    program({'Stand':{'visor':[(0,-3,8),(0,0,0)]},
             'Paint':{'visor':[(4,4,14),(0,3,8)],'brush':[(7,-26,1),(4,25,7)]}})


def finch():
    # Twin feet on a saddle clamped to the crown of the SPARES plaque.
    p=mark(1014,169,231.5)
    scarlet=finish('Coral feathers','ed4029',.06,.38,.16)
    plum=finish('Plum edging','672337')
    for k in sides:
        a=p+12*k*X
        patch('Felt',a+Z*.12,7,4,.85)
        box('Perch foot',a+2*Z,(11,9,4),iron,.9)
    box('Perch',p+Z*5,(42,17,4),brass,1.5)
    box('Perch top',p+Z*7,(44,18,2),gold,.76)
    p+=8*Z
    for k in sides:
        a=p+k*7*X
        patch('Claw shadow',a+Z*.2,8,8,.8)
        box('Finch toe',a+1.1*Z,(6,12,2.2),brass,.8)
        sweep('Shin',[a,a-2*Y+Z*13],2,copper,8)
        for j in (-1,0,1):
            sweep('Talon',[a+2*Z,a+3*j*X-7*Y+Z*2,a+j*4*X-10*Y-Z],
                  [1.35,1,.35],gold)
    orb('Belly',p+Z*27,(18,15,18),scarlet,20)
    orb('Bib',p+Z*24-6*Y,(15,13,14),ivory,18)
    for i in range(3):
        q=p+X*10+5*Y+Z*(20+5*i)
        sweep('Tail',[q,q+13*X+3*Y+2*Z,q+(36-i*4)*X+7*Y+Z*(5*i-2)],
              [4,6,.6],(plum,scarlet,midnight)[i],10)
    joint('wing',p+10*X+30*Z)
    q=p+12*X+28*Z+6*N
    orb('Wing',q,(11,8,14),plum,14,9,0,-.54)
    for i in range(4):
        a=q+3*i*U+7*N
        sweep('Primary',[a,a+8*X-6*U,a+(12+i*2)*X-U*(14-i)],
              [3.2,4,.35],(gold,scarlet,walnut,scarlet)[i])
    joint('voice',p+Z*34)
    h=p+Z*49-8*X
    orb('Flame head',h,(18,15,16),scarlet,18,11)
    for i in range(3):
        a=h+8*U+X*(2+i*5)
        sweep('Crest',[a,a+U*7+X*3,a+U*(21-i*4)+10*X],[5,5.8,.25],plum if i==1 else scarlet)
    relief('Cheek',h+13*N,[(-15,1),(-2,5),(12,1),(7,-9),(-4,-14),(-12,-8)],3,ivory,1)
    eye(h+16*N-4*X+3*U,6.2,-1,plum)
    arc('Brow',h+17*N-4*X+4*U,6,6,1,milk,.23*pi,.9*pi,steps=12)
    a=h-14*X+8*N
    relief('Beak',a,[(-16,-3),(0,4),(4,-3),(0,-5)],10,gold)
    relief('Chin',a,[(-13,-4),(1,-5),(3,-9)],8,copper)
    button('Nostril',a+N*5.1-X,1,1,walnut)
    # An earpiece and tiny speaking tube tie the player to the line.
    a=h+13*X+10*N
    button('Ear pad',a,8.8,8,midnight)
    button('Receiver',a+4*N,7,4,gold)
    button('Back',a+6*N,5,2,teal)
    for i in (-1,0,1):
        button('Vent',a+7*N+i*2.6*X,.8,1,ivory,N,7)
    sweep('Headband',[a,a+9*U-3*X,a+16*U-11*X,a+16*U-20*X],2,gold)
    sweep('Speaking tube',[a,a-9*U+3*X,a-16*U-4*X,a-17*U-22*X,a-13*U-31*X],1.4,midnight)
    orb('Mouthpiece',a-13*U-31*X,(3.4,3,3.5),iron)
    program({'Stand':{'voice':[(3,1,-7),(0,0,0)]},
             'Trill':{'voice':[(-14,17,-11),(-6,10,-8)],'wing':[(-8,-39,5),(-4,-23,5)]}})



def ferryman():
    # A broad oilskin sou'wester over a weathered face. The pilot takes
    # soundings after both stencils have been read, even for a failed test.
    p=mark(1105,-73)
    skin=finish('Tide worn cheeks','b06a4b',.04,.62)
    beard=finish('Salt and pepper','9ba7ad')
    slicker=finish('Yellow oilskin','d88518',.12,.36)
    toe=finish('Tarred boot','40262a')
    footfall(p,11,17,25,'Deck boot')
    for k in sides:
        a=p+k*11*X
        orb('Heel',a-2*Y+8*Z,(8.8,12,7),toe)
        box('Toe cap',a-10*Y+6*Z,(17,10,8),iron,2.8)
        turn('Leg',a,[(8,6),(7,20),(9,25),(7,36)],teal,14)
        button('Sock',a+26*Z,8.5,6,parchment,Z)
        button('Rubber cuff',a+21*Z,9.4,5,midnight,Z)
    turn('Fisher coat',p,[(25,29),(26,33),(22,57),(21,62),(12,68)],slicker,22,depth=.68)
    turn('Coat edge',p,[(26.2,31),(26.4,34)],gold,22,depth=.69)
    curve('Binding',p,[(0,-17,30),(1,-17,49),(0,-15,61)],1.25,parchment)
    for k in sides:
        for i in range(4):
            stud(p+X*k*6+(37+i*7)*Z-Y*(17-i*.8),2.2,midnight)
        shoulder=p+21*k*X+56*Z
        elbow=shoulder+k*6*X-15*Z-8*Y
        orb('Shoulder',shoulder,(7,10,10),slicker)
        sweep('Oilskin elbow',[shoulder,elbow],[7,6],slicker,12)
        button('Patch',elbow,6,7,walnut,X)
        if k<0:
            hand=elbow+7*X-15*Y+5*Z
            sweep('Turned sleeve',[elbow,hand],[6,5],slicker)
            button('Cuff',hand,6.2,7,teal,hand-elbow)
            palm(hand+3*N,skin,5.4)
            # The short coil has a tied throat and a loose tail.
            a=hand+6*N-8*U
            for i in range(4):
                arc('Hawser',a+1.5*i*X,7,11,1.22,ivory,steps=18)
            fillet('Lashing',a+2*N,(-5,9),(9,9),2.5,wax)
            sweep('Loose end',[a+9*X,a+13*X-10*U,a+12*X-18*U],1.1,gold)
    button('Neck wrap',p+65*Z,16,10,teal,Z)
    joint('hat',p+66*Z)
    h=p+84*Z
    orb('Head',h,(18,16,18),skin,21,14)
    f=h+15*N
    orb('Salt beard',f-10*U-5*N,(18,16,14),beard,18,10)
    for k in sides:
        orb('Temple',h+k*15*X,(6,12,14),silver)
        orb('Ear',h+18*k*X+7*N,(4,5,5),skin)
        arc('Hoop',h+k*19*X+9*N-6*U,3.4,4,.96,gold,steps=14)
        eye(f+X*(8*k-1)+4*U,4.1,-1,midnight,peacock)
        fillet('Salt brow',f+4*N+k*8*X,(-5,9-k),(4,9+k),1.7,ivory)
        sweep('Moustache',[f+11*N-4*U,f+k*7*X+11*N-6*U,
              f+k*13*X+10*N-4*U,f+k*16*X+7*N-U],[3.4,4,2.8,.35],silver,9)
        for j in range(3):
            a=f+X*k*(2+5*j)+N*(10-j*1.5)-U*9
            sweep('Curl',[a,a-8*U+k*X,a-(18-j*3)*U-k*3*X],
                  [3.1,3.3,.5],ivory if j==1 else beard)
    orb('Weathered nose',f+N*9-2*X,(5.6,5,4.3),skin)
    a=h+14*U
    turn('Rain brim',a,[(30,-3),(31,0),(21,6),(18,14),(13,17),(7,18)],slicker,22,U)
    button('Hat brim',a-3*U,31,2.7,gold,U,22)
    button('Twill band',a+7*U,21,4.3,teal,U,22)
    stud(a+20*N+8*U,4.5,ivory)
    elbow=p+27*X+41*Z-8*Y
    joint('oar',elbow)
    hand=elbow+18*X-15*Y+16*Z
    sweep('Working arm',[elbow,hand],[6.4,5.6],slicker,12)
    button('Cuff',hand,6.2,7,teal,hand-elbow)
    palm(hand+3*N,skin,5.5)
    a=hand+6*N
    d=U*.985+X*.17
    sweep('Oar loom',[a-36*d,a+37*d],2.7,walnut,10)
    for i in (-30,12,24):
        button('Brass ring',a+i*d,3.6,3,gold,d)
    blade=a+31*d
    relief('Blade',blade,[(-3,-4),(4,-4),(10,9),(7,34),(-13,32),(-10,7)],5,brass,1)
    relief('Ferrule',blade+3*N,[(-12,22),(8,24),(7,33),(-13,31)],1,teal,.4)
    fillet('Spine',blade+3*N,(1,-4),(-2,20),1.5,gold)
    program({'Stand':{'hat':[(2,-4,-6),(0,0,0)]},
             'Sound':{'hat':[(11,-4,8),(6,1,8)],'oar':[(6,6,2),(1,-3,-4)]}})


def weaver():
    p=mark(158,68)
    verdigris=finish('Verdigris silk','47a498',.22,.34)
    cut=finish('Edge of glass','256476',.4,.21)
    garnet=finish('Cut velvet','8b2833')
    footfall(p,15,19,25,'Weaver sole')
    for k in sides:
        a=p+15*k*X
        box('Clog',a+Z*7,(19,24,10),brass,3)
        orb('Pointed toe',a+4*k*X-8*Y+8*Z,(9,11,6),gold)
        turn('Calf',a,[(8,7),(7,17),(9,22),(8,28)],copper,12)
        stud(a+15*Z-7*Y,4,gold)
    turn('Tailcoat',p,[(31,23),(32,28),(24,55),(26,63),(20,69)],teal,20,depth=.68)
    turn('Coat hem',p,[(32.2,24),(32.5,27)],gold,20,depth=.69)
    q=p+46*Z-20*Y
    relief('Waistcoat',q,[(-16,-16),(-13,15),(12,15),(17,-16),(0,-20)],3,garnet,1)
    for k in sides:
        fillet('Pinstripe',q+2*N,(k*7,0),(k*7,-16),1,gold)
        fillet('Lapel',q+4*N,(21*k,19),(0,-6),3.5,brass)
        shoulder=p+k*24*X+54*Z
        elbow=shoulder+10*k*X-10*Y-11*Z
        button('Sleeve',shoulder,9,13,brass,X)
        sweep('Bent elbow',[shoulder,elbow],[7,5.8],brass,10)
        stud(elbow+4*N,5,copper)
        if k<0:
            a=elbow+9*X-13*Y-4*Z
            sweep('Forearm',[elbow,a],5,brass)
            palm(a+4*N,gold,6.5)
            b=a+12*N
            relief('Hanging tag',b,[(-12,8),(8,8),(15,0),(8,-8),(-12,-8)],3,parchment)
            button('Eyelet',b+8*X+2*N,3,2,walnut)
            for i in sides:
                fillet('Tag mark',b+N*2,(-9,i*2),(2,i*2),.97,brass)
    diamond('Cravat',q+8*N+2*U,9,gold)
    diamond('Opal',q+10*N+2*U,5,mint)
    for k,wing in zip(sides,('warp','weft')):
        a=p+k*15*X+Y*8+51*Z
        joint(wing,a)
        for i in (0,1):
            b=a-13*i*U
            rim=[(1,-9),(24,-17),(47,-15),(60,1),(66,27),(61,42),(49,45),(35,39),(14,19)]
            if i: rim=[(0,3),(17,-20),(34,-25),(44,-21),(48,-8),(44,7),(30,8)]
            relief('Wing edge',b,[(k*x,y) for x,y in rim],4,gold,1.2)
            relief('Wing silk',b+N*2,[(k*(x*.9+3),y*.9) for x,y in rim],2,verdigris if i else cut,1)
            for x,y in ([(39,-16),(30,-21)] if i else [(55,32),(48,37),(61,14)]):
                sweep('Vein',[b+4*N,b+k*X*x*.65+N*4+U*.32*y,b+k*x*X+N*4+y*U],1.1,brass)
        a+=k*X*46+4*U+5*N
        button('Eyespot',a,10,3,gold)
        button('Pupil',a+2*N,6,2,midnight)
        stud(a+U*2+2*X+3*N,2,mint)
    joint('head',p+69*Z)
    h=p+96*Z
    orb('Cowl',h,(32,24,28),brass,26,14)
    f=h+20*N
    for k in sides:
        a=h+21*k*X+18*U
        end=a+19*k*X+24*U
        sweep('Antenna',[a,a+X*k*9+17*U,a+X*k*12+23*U,end],[2.6,2.1,1.8,1.7],midnight)
        orb('Antenna tip',end,(4.5,)*3,amber)
        a=f+14.5*k*X
        button('Eye socket',a,15.5,9,midnight)
        button('Eye rim',a+5*N,14,5,gold)
        orb('Green lens',a+6*N,(11,10,11),verdigris,18,11)
        orb('Iris',a+14*N+X,(5.2,4,8),midnight)
        orb('Catch light',a+17*N+4*X+4*U,(2.7,)*3,wick)
    diamond('Beak',f+10*N-12*U,5.4,gold)
    a=h+19*U
    turn('Peaked cap',a,[(27,0),(25,7),(22,13),(20,14)],teal,22,U)
    button('Peak',a+7*N,30,4,midnight,U,20)
    button('Braid',a+6*N+3*U,29,2.7,gold,U,20)
    diamond('Crest',a+33*N+6*U,6,gold)
    elbow=p+34*X-10*Y+43*Z
    joint('needle',elbow)
    a=elbow+10*X-17*Y+9*Z
    sweep('Forearm',[elbow,a],[5.6,5.1],brass)
    palm(a+4*N,gold,6.2)
    a+=8*N
    sweep('Needle',[a-16*U,a+37*U-6*X],[.45,2.3],gold,9)
    q=a+37*U-6*X
    arc('Needle eye',q,2.7,4,1.2,gold,steps=14)
    sweep('Thread',[q,q+8*X+U*7,q+17*X+U*5,q+24*X-9*U,q+22*X-26*U,
          q+14*X-35*U,a],1.4,ivory)
    program({'Stand':{'head':[(2,-2,5),(0,0,0)]},'Stitch':{'head':[(4,2,12),(2,3,7)],
             'needle':[(4,-26,3),(4,13,6)],'warp':[(-6,11,3),(-2,4,1)],'weft':[(6,-11,-3),(2,-4,-1)]}})


def bailiff():
    # The Bailiff's amber signal eyes, glazed mortarboard and folded jabot
    # match the courtroom portrait. The stamp rests on the instrument side.
    p=mark(755,-66)
    velvet=finish('Venetian velvet','862c26',.12,.53)
    jade=finish('Jade enamel','216066',.52,.28)
    lapel=finish('Blue black wool','14293c')
    footfall(p,15,19,28,'Court heel')
    for k in sides:
        a=p+15*k*X
        box('Court boot',a+Z*8,(19,27,13),walnut,3.1)
        box('Shoe cap',a+Z*7-9*Y,(20,12,10),midnight,2.6)
        box('Strap',a+Z*13-8*Y,(17,6,4),copper,1.3)
        box('Buckle',a+Z*14-10*Y,(8,5,5),gold,1)
        turn('Telescoping leg',a,[(8,10),(8,18),(6,23),(6,33)],iron,14)
        button('Fluted gaiter',a+20*Z,9,9,gold,Z,16)
        stud(a-8*Y+19*Z,3.6,teal)
    turn('Judicial robe',p,[(32,24),(32,29),(25,48),(32,65),(21,71),(12,72)],jade,24,depth=.7)
    turn('Bound robe',p,[(32.3,25),(32.3,28)],brass,24,depth=.71)
    button('Neck linkage',p+Z*73,15,12,iron,Z)
    for k in sides:
        a=p+k*28*X+61*Z
        b=a+k*6*X-10*Y-17*Z
        orb('Shoulder pad',a,(10,12,12),jade,16,10)
        sweep('Sleeve',[a,b],[9.5,7.5],jade,11)
        button('Epaulette',a+9*Z,10.5,4,gold,Z)
        button('Elbow',b,7,12,iron,X)
        stud(b+6*N,4,amber)
        if k>0:
            c=b-9*X-19*Y-4*Z
            sweep('Bent sleeve',[b,c],[7,6],jade,10)
            button('Linen cuff',c,7,7,ivory,c-b)
            palm(c+5*N,gold,6.5)
            d=c+10*N
            button('Order tube',d,4,30,parchment,X)
            for sign in sides:
                button('Paper roll',d+15*sign*X,4.6,4,brass,X)
            button('Red ribbon',d,4.5,5,wax,X)
            stud(d+5*N-U,4,wax)
        # A shaped lapel folded over the coat. Recessed foil follows
        # the return and separates the velvet from the darker wool.
        q=p-22*Y+50*Z
        edge=[(7,-19),(20,-4),(16,0),(26,8),(13,19),(4,14)]
        relief('Lapel guard',q,[(x*k,y) for x,y in edge],4,gold,1)
        relief('Velvet facing',q+N*2,[(x*k*.89,y*.88) for x,y in edge],3,velvet,.6)
        stud(q+20*k*X+7*U+N*3,2.3)
        stud(q+10*k*X-16*U+4*N,2.2)
    for i in (2,1,0):
        q=p+56*Z-22*Y+N*(8-i)-U*7*i
        w=11-i
        relief('Ruffled linen',q,[(-w,5),(w,5),(w+2,-4),(0,-8),(-w-2,-4)],4,ivory,.8)
        for k in sides:
            fillet('Jabot pleat',q+2.2*N,(0,-6),(k*(w-1),-3),.66,brass)
    joint('judge',p+Z*72)
    h=p+Z*97
    # The faceted chin is narrower than the lamp panel.
    outline=[(-28,19),(28,19),(25,-10),(8,-23),(-9,-23),(-25,-10)]
    relief('Head casting',h,outline,39,brass,3.8)
    f=h+20*N
    relief('Face plate',f,outline,4,gold,1.8)
    relief('Mask',f+2.3*N,[(-26,12),(-8,15),(9,15),(26,12),(23,-6),
            (7,-12),(-7,-12),(-23,-6)],4,jade,1)
    for k in sides:
        a=h+k*28*X
        button('Ear receiver',a,10,10,gold,X,14)
        button('Ear bolt',a+k*6*X,6,5,brass,X,8)
        q=a+8*N
        sweep('Copper wire',[q,q+12*U,q+21*U-4*k*X],1.6,gold,9)
        orb('Indicator',q+U*21-4*k*X,(2.8,)*3,amber)
        q=f+k*13*X+5*N
        button('Lantern rim',q,10.5,6,gold,N,18)
        button('Inset',q+3*N,8.3,4,midnight,N,16)
        orb('Amber eye',q+5*N,(5.4,5.2,5.4),amber,16,10)
        arc('Catchlight',q+9*N,4,4,1.05,wick,.28*pi,.92*pi,steps=9)
        fillet('Ivory brow',q+N*8,(-7,7-2*k),(7,7+2*k),1.2,milk)
    relief('Nose',f+11*N,[(0,3),(5,-10),(0,-12),(-5,-10)],7,copper,.8)
    arc('Clerk smile',f+3*N-14*U,6,2.4,.9,midnight,pi,2*pi,steps=10)
    hat=h+16*U
    turn('Crown',hat,[(26,-2),(24,5),(30,14),(29,17)],jade,22,U,depth=.81)
    button('Brim',hat+7*N,29,4,gold,U,24)
    box('Mortarboard',hat+16*U,(62,41,6),teal,2.1,-.5)
    box('Bound edge',hat+18*U,(63,42,2.8),gold,1.2,-.5)
    badge=hat+U*10+32*N
    diamond('Civic seal',badge,9,gold)
    fillet('Stem',badge+N*1.4,(0,-4),(0,5),1,lapel)
    fillet('Arm',badge+N*1.4,(-4,1),(4,1),1,lapel)
    fillet('Foot',badge+N*1.4,(-2,-4),(2,-4),1,lapel)
    elbow=p-34*X-10*Y+44*Z
    joint('seal',elbow)
    hand=elbow-4*X-17*Y+6*Z
    sweep('Stamp sleeve',[elbow,hand],[7.2,6],jade,11)
    button('White cuff',hand,7.2,6,ivory,hand-elbow)
    palm(hand+4*N,gold,6.4)
    q=hand+8*N
    turn('Rosewood stamp',q,[(9,-11),(5,-7),(3,4),(6,9),(7,14),
          (4,17)],walnut,16)
    button('Stamp die',q-12*Z,10,5,brass,Z)
    button('Wax rim',q-15*Z,9,2,wax,Z)
    button('Pommel',q+14*Z,6.7,4,gold,Z)
    program({'Stand':{'judge':[(1,2,-7),(0,0,0)]},
             'Seal':{'judge':[(4,0,-8),(9,-6,-8)],'seal':[(-23,17,4),(21,-7,-8)]}})


def courier():
    # A short, spring-mounted metal postman in a swept winged cap. The
    # courier offers an ivory report while the second hearing is open.
    p=mark(443,-55)
    enamel=finish('Aviator enamel','356983',.39,.32)
    feather=finish('Swift plume','77c5ba',.24,.34)
    post=finish('Red dispatch leather','a13a27')
    footfall(p,12,14,23,'Courier sole')
    for k in sides:
        a=p+12*k*X
        box('Shoe',a+Z*7,(14,22,10),midnight,2.7)
        box('Bright toe',a+Z*6-8*Y,(15,10,9),brass,2.3)
        turn('Shin',a,[(6,8),(6,12),(4,14),(4,31),(6,33)],silver,12)
        for z in (14,19,24):
            button('Spring',a+Z*z,5.6,2,iron,Z,10)
        stud(a-4*Y+27*Z,4,amber)
    turn('Fitted jacket',p,[(20,29),(21,32),(16,43),(22,54),(16,61),(9,62)],enamel,16,depth=.72)
    turn('Binding',p,[(21.3,31),(21.3,33)],gold,18,depth=.72)
    for k in sides:
        q=p+10*k*X+45*Z-12*Y
        for i in range(3):
            stud(q+i*5*U,1.8)
        a=p+19*k*X+53*Z
        orb('Shoulder',a,(7,8,8),teal,14)
        stud(a+7*N,4,feather)
        elbow=a+9*k*X-10*Y-12*Z
        sweep('Elbow tube',[a,elbow],[5,4],copper,10)
        stud(elbow+4*N,4)
        if k<0:
            b=elbow+5*X-11*Y+6*Z
            sweep('Arm',[elbow,b],[4,5],enamel,10)
            button('Brace',b,6,5,gold,b-elbow)
            palm(b+4*N,silver,4.8)
    # Two folded vanes and two raised shafts under the satchel strap.
    for k in sides:
        a=p+14*k*X+9*Y+42*Z
        for i in range(3):
            b=a+(27-i*3)*k*X+(31-10*i)*U
            path=[a-i*6*U,a+(14-i*1.8)*k*X+(15-i*8)*U,b]
            sweep('Feather',path,[5,7.5,.5],feather if i==0 else teal,9)
            sweep('Quill',[v+N*5 for v in path],[1.2,1,.48],gold,6)
    curve('Courier strap',p,[(15,-4,58),(8,-14,51),(-16,-16,33)],2.8,walnut)
    a=p-14*X-19*Y+32*Z
    box('Satchel',a,(21,11,15),walnut,2.1)
    box('Satchel lid',a+4*Z-5*Y,(23,4,10),post,1.8)
    box('Buckle',a+2*Z-8*Y,(7,2,6),gold,.8)
    box('Post slot',a+2*Z-9*Y,(4,1,3.4),midnight,.4)
    button('Scarf',p+Z*61,13,7,wax,Z)
    button('Cord',p+62*Z,13.5,2,silk,Z)
    joint('cap',p+Z*61)
    h=p+Z*78
    turn('Face hull',h,[(10,-18),(19,-10),(21,8),(17,15)],teal,12,U)
    f=h+15*N
    relief('Cheek plates',f,[(-17,9),(16,8),(16,-6),(6,-15),
           (-6,-15),(-17,-6)],6,iron,1)
    relief('Nose panel',f+3*N,[(-6,-14),(0,1),(6,-14)],3,silver,.5)
    fillet('Ridge',f+N*5,(0,-12),(0,-6),1.2,midnight)
    for k in sides:
        button('Temple',h+20*k*X,7,7,gold,X)
        a=f+k*8*X+3*N+2*U
        button('Round bezel',a,7,5,gold,N,15)
        button('Inset',a+2*N,5.9,4,midnight)
        button('Blue eye',a+4*N,4.4,2,mint)
        button('Glint',a+6*N+U-1.2*X,1.8,1,wick,N,10)
    a=h+13*U
    turn('Post cap',a,[(19,-3),(18,3),(24,10),(20,16),(8,19)],enamel,16,U)
    button('Cap band',a+3*U,21,3,gold,U)
    button('Cap visor',a+8*N,22,2.8,midnight,U)
    stud(a+23*N+7*U,4.6,amber)
    sweep('Tall plume',[a-10*X,a+21*U-18*X,a+28*U-25*X,a+30*U-33*X],
          [2,6,5,.6],feather)
    sweep('Plume spine',[a-10*X+4*N,a+22*U-18*X+5*N,a+29*U-28*X+2*N],1,gold)
    elbow=p+28*X-10*Y+41*Z
    joint('letter',elbow)
    hand=elbow+4*X-14*Y+8*Z
    sweep('Delivery arm',[elbow,hand],[5,4],enamel,12)
    button('Cuff',hand,5.3,5,gold,hand-elbow)
    palm(hand+N*4,silver,5)
    a=hand+10*N
    relief('Bridge report',a,[(-16,-12),(16,-12),(16,12),(-16,12)],4,ivory,1)
    for k in sides:
        fillet('Fold',a+2.2*N,(k*15,11),(0,-1),.95,brass)
        fillet('Corner',a+2.2*N,(k*15,-11),(k*7,1),.72,parchment)
    button('Report seal',a+3*N,5,3,wax)
    stud(a+4*N,2.2)
    program({'Stand':{'cap':[(1,4,7),(0,0,0)]},
             'Report':{'letter':[(2,-52,2),(4,-27,1)],'cap':[(3,6,14),(2,2,10)]}})


performances = {
    'CH13': lamplighter, 'CH14': dyer, 'CH15': finch, 'CH16': ferryman,
    'CH17': weaver, 'CH18': bailiff, 'CH19': courier,
}
