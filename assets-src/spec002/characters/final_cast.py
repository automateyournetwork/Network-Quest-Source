# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The final six Iron City residents. Use after cast.begin in build_cast.

All dimensions are sixtieths of a metre. X points east, Y away and Z up.
The U and N axes follow the 29 degree camera. Each hinge owns its geometry.
"""
from cast import (V, X, Y, Z, U, N, sides, sin, cos, pi, radians, orb, turn, relief,
                  eye, joint, box, patch, sweep, arc, button, finish, program,
                  ink, midnight, iron, brass, gold, walnut, teal, peacock, silver,
                  milk, amber, wick, wax, silk, mint, ivory, parchment, sky, copper)
from workshop_cast import curve, fillet, stud, palm, footfall
from district_cast import diamond, mark


def vane(p, bend, end, breadth, mat, edge):
    """Cambered vanes. The raised shaft follows the outer web."""
    q, r = p+bend, p+end
    rim = N.cross(end).normalized()
    sweep('Feather', [p,q,r], [breadth*.65,breadth,.42], mat, 10)
    sweep('Raised shaft', [p+N*(breadth*.58),q+(N*.91+rim*.25)*breadth,r],
          [1.1,.83,.31],edge,5)


def stripe(p, r, normal, first=gold):
    button('Cuff',p,r,5,first,normal,14)
    button('Cuff seam',p+normal*2.1,r*1.01,1.3,brass,normal,14)


def swift():
    # The eastern aerial end is solid at (954,158,234). The brass saddle
    # reaches forward below the independent PR099 leg tag. Leave its face clear.
    p = mark(954,158,234)
    patch('Shoe contact',p+.18*Z,4.8,4.6,.8)
    box('Bracket foot',p+Z*2,(9,9,4),iron,1.1)
    q = mark(1007,106,236)
    sweep('Cantilever',[p+Z*3,p+V((9,-11,-10)),q-22*X-7*Z,q-9*X-2*Z],3.1,brass,10)
    sweep('Tension bow',[p+Z*3,q-21*X+Z],1.6,gold)
    box('Foothold',q,(46,12,8),midnight,2.5)
    box('Flight rail',q+5*Z,(47,12,3),brass,1)
    for s in sides:
        stripe(q+22*X*s,6,s*X)
        foot=q+7*s*X+6.5*Z
        patch('Pad shadow',foot+.22*Z,6,5,.8)
        box('Swift toe',foot+Z*1.6,(9,9,3.2),copper,1)
        for j in (-1,0,1):
            curve('Gripping talon',foot+j*X*3,[(0,0,2.5),(0,-5,2),(0,-7,-1),(0,-6,-4)],
                  [1.7,1.65,1.4,.35],gold)
        sweep('Shank',[foot+2*Z,foot+10*Z+X*s,q+X*(s*6-4)+25*Z],[2.5,2,3.6],brass)
    blue=finish('Indigo flight feathers','1e3553',.13,.44)
    p=mark(1003,107,281)
    # A split tail, pale gorget and vermilion tie crossing the shoulder.
    sweep('Back',[p-19*X+5*U,p,p+24*X-5*U,p+36*X-6*U],[11,18,11,4],blue,18)
    orb('Ivory bib',p-4*X-5*U+10*N,(19,13,12),ivory,18,11,lean=.22)
    arc('Silk tie',p-11*X,17,16,3.1,wax,a=U,b=N)
    button('Tie knot',p-11*X-4*U+21*N,4,3,gold)
    joint('head',p-15*X+3*U)
    face=p-20*X+7*U
    orb('Glossy crown',face,(18,16,17),blue,18,11)
    orb('White throat',face-6*X-6*U+7*N,(11,9,9),milk)
    eye(face-6*X+3*U+14*N,6,-1,gold,amber)
    sweep('Fine bill',[face-13*X+N*5,face-17*X+6*N,face-30*X+8*N-3*U],[5.8,4.1,.35],gold)
    fillet('Bill seam',face+N*11,(-15,-1),(-27,-3),.8,ink)
    joint('fork',p+23*X-5*U)
    for s in sides:
        vane(p+22*X-5*U,23*X+(4*s-3)*U,51*X+(15*s-4)*U,5.3,blue,gold)
    for s,name in [(-1,'far_wing'),(1,'near_wing')]:
        hinge=p+4*X+7*U+s*N*9
        joint(name,hinge)
        elbow=hinge+X*(10*s+4)+U*(35-5*s)+N*(32+8*s)
        tip=elbow+X*(44+17*s)+(17+4*s)*U+N*8
        sweep('Carpal arch',[hinge,elbow-8*U,elbow,tip],[9,11,8,.42],blue,12)
        sweep('Golden leading edge',[hinge+9*N,elbow+8*N,tip],[1.4,1.7,.32],gold)
        for i in range(5):
            start=hinge.lerp(elbow,1-i*.205)
            reach=tip-start-i*(4*X+8.5*U)-4*U
            vane(start,reach*.42+U*3,reach,5.7,teal if i%2 else blue,
                 peacock if i in (1,3) else gold)
        for i in range(3):
            start=hinge.lerp(elbow,.3+i*.24)+N*8
            vane(start,8*X+U*4,16*X+3*U,3.6,peacock,ivory)
    program({
        'Stand':{'head':[(3,-8,-7),(1,2,-2)],'fork':[(0,6,1),(0,-1,0)],
                 'far_wing':[(7,-3,0),(1,0,0)],'near_wing':[(-5,3,0),(0,1,0)]},
        'Lift':{'head':[(-8,12,6),(-5,8,2)],'fork':[(5,13,2),(2,8,0)],
                'far_wing':[(7,-22,-7),(4,-16,-5)],'near_wing':[(-9,-15,6),(-5,-11,4)]},
    })


def keeper():
    # Front of the two original roost bars. Its crown is exactly 43 off the deck.
    p = V((0,-22,43))
    tawny = finish('Tawny flight coat','8e492c',.09,.52)
    plum = finish('Railway velvet','92232b',.07,.62)
    for s in sides:
        foot=p+13*s*X
        patch('Toe nest',foot+.25*Z,10.7,4.8,.81)
        box('Owl toe',foot+2*Z,(16,8,4),brass,1.8)
        sweep('Ankle',[foot+Z*3,foot+Z*19+6*Y],[5.4,6.8],brass)
        for j in (-1,0,1):
            curve('Hooked talon',foot+j*5*X,[(0,5,3),(0,0,4.2),(0,-6,2.6),(0,-10,-3),(0,-9,-9)],
                  [2.7,3,2.6,2,.65],gold,9)
    chest=p+Z*38+Y*10
    orb('Barred back',chest,(36,29,36),tawny,22,13)
    orb('Ruff',chest-Y*14,(28,21,34),parchment,18,10)
    for row in range(3):
        for j in range(4-row):
            p0=chest+N*(32-row*2)+X*(j*10-15+5*row)-U*(10+7*row)
            relief('Scallop',p0,[(-4,3),(0,1),(4,3),(0,-4)],1.9,tawny,.3)
    for s in sides:
        relief('Railway coat',chest+N*26,[(15*s,-28),(31*s,-17),(29*s,9),
                                         (8*s,16),(12*s,0)],6,teal,1.4)
        sweep('Bound lapel',[chest+N*30+X*s*x+U*y for x,y in [(13,-23),(17,-9),(11,-7),(19,3),(7,12)]],
              1.6,gold)
    turn('Velvet scarf',chest,[(28,9),(35,13),(36,20),(32,25)],plum,20,depth=.88)
    arc('Scarf edge',chest+14*Z,35,31,1.6,silk,b=Y)
    diamond('Brass clasp',chest-32*Y+12*Z,8,gold)
    diamond('Enamel centre',chest-32*Y+12*Z+N*2,5,teal)
    for s,name in [(-1,'mantle'),(1,'register')]:
        a=chest+29*s*X+9*Z
        joint(name,a)
        orb('Wing cover',a-X*2*s-U*13,(15,24,29),midnight,17,10,lean=-s*.18)
        for j in range(4):
            vane(a+N*18+X*s*(10-j*6),X*s*4+N*2-U*14,
                 X*s*(6-j*2)+N*4-U*(32+j*3),5.6,peacock if j%2 else teal,gold)
        if s<0:
            continue
        # Small bound index on the movable right wing. The actual readable
        # station register remains independent, including the absent case.
        book=a+N*23+X*10-U*15
        box('Calf binding',book,(26,10,30),walnut,2.8,tilt=-radians(29))
        box('Paper block',book+N*2+X,(24,9,27),ivory,1.4,tilt=-radians(29))
        box('Book cover',book+N*7,(26,3.5,30),teal,1,tilt=-radians(29))
        sweep('Spine',[book+N*4-11*X+15*U,book+N*4-11*X-15*U],4.8,brass)
        for z in (-10,9):
            fillet('Index line',book+N*9,(-6,z),(10,z),1,gold)
        diamond('Book seal',book+N*9+2*X,6,gold)
        fillet('Silk marker',book+5*N,(6,-14),(6,-21),1.8,silk)
        for j in range(3):
            vane(book+13*X+5*N-U*(j*4),N*5-4*X,N*6-9*X,2.55,peacock,ivory)

    q=chest+48*Z
    joint('monocle',q-14*Z)
    orb('Tawny crown',q,(41,32,36),tawny,24,15)
    for s in sides:
        vane(q+X*25*s+11*U,8*X*s+13*U,21*X*s+26*U,11,walnut,brass)
        vane(q+X*27*s+12*U+10*N,9*X*s+10*U,16*X*s+20*U,6,parchment,gold)
        cheek=q+X*s*16+N*23
        orb('Heart shaped ruff',cheek,(21,15,23),parchment,18,12,tilt=-radians(29))
        arc('Ruff lining',cheek+N*10,17,18,2.6,ivory,pi*.09,pi*1.75,steps=20)
        eye(cheek+N*9+U*1.7,13,1,walnut,amber)
        sweep('Expressive brow',[cheek+N*20+X*s*x+U*z for x,z in [(-13,10),(0,15),(11,14),(16,18)]],
              [2.1,3.8,2.7,.7],milk)
        for j in range(3):
            v=cheek+N*16-U*(15-1.4*j)+s*X*(7*j-5)
            sweep('Facial barring',[v,v-X*s*2-U*5],[1.6,.28],tawny)
    sweep('Hooked bill',[q+N*46-3*U,q+N*51-U*9,q+N*54-U*19],[5.9,5.1,.7],gold,10)
    fillet('Bridge of bill',q+N*56,(0,-8),(0,-16),.9,milk)
    lens=q+X*16+U+N*52
    arc('Monocle',lens,16.2,16.2,2.2,gold)
    arc('Lens glint',lens+N,13.4,13.4,1.1,mint,.55*pi,.93*pi,steps=9)
    for j in range(8):
        t=j/7
        arc('Eyeglass chain',lens+(13+8*sin(t*pi))*X-(11+38*t)*U-N*t*24,1.2,3.5,.66,gold,steps=9)
    cap=q+U*25-X*3
    a=(U-X*.105).normalized()
    turn('Railway cap',cap,[(29,-2),(32,5),(36,11),(34,17),(24,21),(5,22)],teal,22,a,.76)
    turn('Cap band',cap,[(30,-1),(33,1),(34,7),(32,9)],gold,22,a,.77)
    orb('Laquered visor',cap+N*24-U*3,(29,13,3.2),midnight,20,8,tilt=-radians(29),lean=-.1)
    button('Keeper crest',cap+N*33+3*U,8.8,3,gold)
    relief('Engraved wings',cap+N*35+U*3,[(-6,2),(0,-1),(6,4),(0,-5)],1.6,midnight)
    program({
        'Stand':{'monocle':[(2,-5,6),(0,1,2)],'mantle':[(3,3,0),(1,0,0)]},
        'Consult':{'monocle':[(8,8,18),(5,4,13)],'register':[(-17,-33,3),(-11,-23,4)],
                   'mantle':[(1,12,-6),(0,8,-3)]},
    })


def harbour_link(p, width, height, angle):
    v = X*cos(angle)+N*sin(angle)
    arc('Forged oval',p,width,height,2.15,gold,a=v,steps=16)
    button('Weld',p+v*width,2.55,3.8,brass,U,8)


def chainwright():
    # Three oak courses carry three separate pairs of load-bearing feet.
    p=mark(180,108)
    shell=finish('Vermilion carapace','d74220',.25,.3,.06)
    lining=finish('Cream shell lining','ffad65',.12,.47,.08)
    cap=finish('Harbour indigo','1d5065',.19,.4)
    patch('Apron shade',p+Z*.31,76,37,.56)
    for s in sides:
        for i in range(3):
            end=p+X*s*(47+11*i)+Y*(i-1)*28
            elbow=end-X*s*(6+i*2)+Z*(21+i*4)
            base=p+X*s*23+Y*(i-1)*11+Z*(28+4*i)
            patch('Claw shade',end+Z*.39,11,13,.8)
            box('Shell foot',end+Z*1.7,(8,10,3.4),walnut,1.35)
            sweep('Armoured leg',[base,elbow-3*s*X,elbow],[6.5,6,4.1],shell,10)
            button('Leg hinge',elbow,6,10,brass,-Y,10)
            stud(elbow-6*Y,3,lining)
            sweep('Tapered shank',[elbow,end+Z*10,end+Z*2],[5.3,4,2.8],copper,10)
            stripe(base.lerp(elbow,.55),6.7,(elbow-base).normalized(),midnight)
    trunk=p+47*Z
    orb('Oilskin waistcoat',trunk,(45,32,28),teal,22,11)
    turn('Belt',p,[(38,26),(41,29),(41,35),(40,37)],midnight,22,depth=.72)
    for s in sides:
        sweep('Seaman collar',[trunk-29*Y+s*x*X+z*Z for x,z in [(24,9),(16,-1),(0,-13)]],
              [3,4,3],ivory)
        sweep('Collar piping',[trunk-33*Y+s*x*X+z*Z for x,z in [(24,9),(16,-1),(0,-13)]],
              1.1,brass)
    centre=trunk-30*Y-12*Z
    button('Belt seal',centre,7,6,gold)
    diamond('Quay mark',centre+4*N,4.5,teal)
    for s,name in [(-1,'grip'),(1,'weigh')]:
        a=trunk+34*s*X
        joint(name,a)
        elbow=a+23*s*X-7*Y-6*Z
        knuckle=elbow+11*s*X+U*16
        sweep('Sleeve',[a,elbow,knuckle],[11,9,8.5],cap,12)
        button('Shoulder cap',a+6*N,9,8,iron)
        stud(a+12*N,5.2)
        stripe(elbow.lerp(knuckle,.66),10,(knuckle-elbow).normalized())
        orb('Fist',knuckle+U*9,(16,13,15),shell,17,10)
        for k in sides:
            v=knuckle+X*s*k*7+U*15
            d=15 if k<0 else 20
            sweep('Opposing pincer',[v,v+X*s*k*5+9*U,v+X*s*k*3+d*U,
                                     v-X*s*k*4+U*(d+7)],[8,6.5,4.2,.65],shell,11)
            sweep('Bright inner claw',[v+5*N,v+X*s*k+U*9+4*N,v-X*s*k*3+U*(d+5)+N],
                  [2.4,2,.46],lining,7)
        for i in range(3):
            stud(knuckle+12*N+(7+i*3)*U+X*s*(i*3-2),1.35,lining)
        if s==1:
            # A tagged test chain. A passing or failed bundle can both be read.
            top=knuckle+U*26+N*13
            sweep('Grip pin',[top-N*14,top+N*2],2.1,brass)
            for i in range(4):
                harbour_link(top-15*i*U+N*(3+i),6,10,.27 if i%2 else 1.23)
            diamond('Weight',top-59*U+7*N,8,brass)
            diamond('Inlaid iron',top-59*U+9*N,5,midnight)
            stud(top-59*U+11*N,2.2)
    face=p+Z*74
    joint('shell',face-14*Z)
    orb('Shore crab',face,(43,33,26),shell,22,14)
    for s in sides:
        q=face+U*5+X*s*21+N*23
        orb('Eyesocket',q-6*N,(17,14,17),lining,16,10)
        eye(q,13,1,ivory,sky)
        arc('Goggle rim',q+N*6,14.7,14.7,2.1,gold)
        for i in range(3):
            button('Speckle',q+N*7+X*s*(4+i*4)-U*(15-i*2),1.25,1.4,milk)
    arc('Smile',face+36*N-3*U,8,6,1.7,ink,1.12*pi,1.91*pi,steps=12)
    top=face+18*U
    turn('Harbour helmet',top,[(31,0),(34,4),(32,12),(26,18),(13,21),(2,22)],cap,22,U,.85)
    turn('Hatband',top,[(35,2),(36,3),(36,8),(34,9)],brass,22,U,.86)
    orb('Peak',top+26*N,(32,13,4),ink,20,8,tilt=-radians(29))
    seal=top+31*N+U*8
    button('Harbour seal',seal,10,6,gold)
    button('Seal inlay',seal+4*N,7,3,midnight)
    for s in sides:
        arc('Linked rings',seal+7*N+X*s*2.25,3.7,4.4,1.12,gold,steps=14)
    program({
        'Stand':{'shell':[(2,-2,5),(0,0,2)],'grip':[(-4,-4,-5),(0,-1,0)],
                 'weigh':[(3,3,0),(0,1,0)]},
        'Weigh':{'shell':[(3,4,13),(0,4,9)],'grip':[(4,11,9),(1,7,3)],
                 'weigh':[(-9,-22,1),(-5,-16,2)]},
    })


def diver():
    # A riveted copper bell, laminated faceplate, twin exhausts and lamp.
    # The hand lens faces the ticket, independent of the Po7 verdict.
    p=mark(1042,204)
    lead=finish('Lead shoe','343141',.55,.4)
    leather=finish('Waterproof leather','8d4425',.11,.62)
    plate=finish('Deep water','0e3844',.39,.17,.11)
    footfall(p,13,20,29,'Lead sole',lead)
    for s in sides:
        a=p+s*13*X
        box('Weighted boot',a+Z*7,(19,28,11),leather,3.7)
        box('Toe guard',a+Z*7-11*Y,(20,10,9),brass,2.1)
        for j in (-1,1):
            stud(a-16*Y+Z*7+X*j*5,1.7)
        turn('Canvas leg',a,[(9,7),(10,15),(8,20),(10,26),(10.5,38)],teal,14)
        for z in (14,18,22):
            button('Ankle rib',a+Z*z,10,2.5,iron,Z)
        button('Knee pad',a+26*Z-8*Y,8,4,leather,-Y,12)
    turn('Pressure suit',p,[(21,29),(25,34),(23,49),(28,64),(26,72),(17,79)],iron,20,depth=.77)
    turn('Weight belt',p,[(26,33),(27,36),(26,42),(24,44)],leather,20,depth=.8)
    for s in sides:
        sweep('Harness',[p+s*x*X-y*Y+z*Z for x,y,z in [(20,8,75),(13,19,60),(13,18,41)]],3.4,brass)
        box('Ballast',p+X*s*16-Y*16+Z*38,(11,12,13),lead,2)
        box('Buckled strap',p+X*s*16-Y*21+Z*42,(10,4,5),gold,1)
    button('Air gauge',p+Z*57-20*Y,9,5,gold)
    button('Porcelain dial',p+Z*57-20*Y+N*3,6,2,milk)
    fillet('Pointer',p+Z*57-20*Y+N*4.5,(0,-3),(-3,4),1.3,ink)
    for i in range(5):
        button('Collar bellows',p+Z*(70+i*3)-Y*(i*3.5),28+i*.75,3.6,
               brass if i in (0,4) else midnight,Z,20)

    # Fix both ends of the return hose to the stationary collar and belt.
    hose=[(21,6,78),(43,10,97),(55,10,93),(60,9,70),(60,6,47),(56,1,27),(48,-6,21),
          (40,-8,22),(33,-14,30),(20,-15,43)]
    curve('Return hose',p,hose,4,midnight,10)
    for i in range(len(hose)-1):
        a,b=map(V,hose[i:i+2])
        for t in (.3,.75):
            button('Hose rib',p+a.lerp(b,t),4.7,2.4,brass if i in (0,8) else iron,(b-a).normalized(),9)

    for s,name in [(-1,'lens'),(1,'trim')]:
        a=p+X*s*23+Z*64
        joint(name,a)
        b=a+X*s*13-Z*16-6*Y
        q=b+X*s*(15 if s<0 else 2)-16*Y+Z*(11 if s<0 else 2)
        sweep('Sleeve',[a,b,q],[11,9,8],teal,12)
        orb('Elbow',b,(10,10,10),teal)
        for t in (.21,.42,.63):
            button('Sleeve folds',a.lerp(b,t),10.3-t,3,peacock,(b-a).normalized(),12)
        stripe(b.lerp(q,.73),10,(q-b).normalized())
        palm(q,leather,9)
        if s>0:
            continue
        lens=q+U*23-X*3+N*5
        sweep('Probe handle',[q-8*U+N*6,lens-7*U],3.8,brass,10)
        button('Ground glass',lens,13,7,gold)
        button('Deep rim',lens+4*N,10,4,plate)
        button('Polished centre',lens+6*N,8,3,sky)
        fillet('Light through glass',lens+8*N,(-6,-4),(5,6),1.7,mint)
        stud(q+10*N,3.7)
    q=p+Z*101-Y*32
    joint('helmet',p+Z*83)
    orb('Diving bell',q,(34,32,36),copper,24,17)
    for s in sides:
        h=q+31*s*X
        button('Valve housing',h,12,11,brass,X*s)
        button('Perforated outlet',h+6*s*X,9,6,iron,X*s)
        for i in range(3):
            button('Outlet rib',h+X*s*(3+i*3.1),10,1.7,gold,X*s,12)
        sweep('Crown ridge',[q+32*s*X,q+27*s*X+20*U,q+13*s*X+31*U,q+33*U],2.8,brass,9)
    window=q+26*N
    for i,(r,mat) in enumerate([(31,brass),(29,gold),(24,walnut),(22,midnight),(20,plate)]):
        button('Window flange',window+3*i*N,r,5,mat,N,24)
    for j in range(12):
        d=pi*j/6
        stud(window+26.3*(cos(d)*X+sin(d)*U)+6*N,2.35,iron)
    for s in sides:
        a=window+15*N+6.7*s*X-2*U
        orb('Twin lights',a,(3.9,3.8,6.7),mint,12,8,tilt=-radians(29))
        button('Lit filament',a+4*N+U*2,1.7,2,wick,N,8)
    arc('Glass caustic',window+15*N,17,17,1.5,sky,.64*pi,1.03*pi,steps=10)
    fillet('Skylight',window+15*N,(-9,10),(-1,16),1,milk)
    button('Lamp socket',q+22*U+22*X+16*N,10,11,iron)
    button('Lamp',q+22*U+22*X+23*N,8,7,gold)
    button('Lamp core',q+22*U+22*X+27*N,5.7,4,wick)
    program({
        'Stand':{'trim':[(6,-8,-5),(0,1,0)],'helmet':[(2,4,-3),(0,0,-2)]},
        'Inspect':{'lens':[(-19,19,-16),(-15,14,-9)],'helmet':[(6,6,-14),(4,4,-11)],
                   'trim':[(8,-13,6),(4,-9,2)]},
    })


def official_face(head, skin, hair, post):
    """Face in three-quarter view. Eyebrows, eyelids and glasses turn with the head."""
    turn_side=1 if post else 0
    orb('Cheeks',head,(24,22,26),skin,24,16)
    orb('Nape',head-4*X*turn_side-11*N+6*U,(25,19,23),hair,18,12)
    for s in sides:
        ear=head+X*s*22+5*N-5*U
        orb('Ear',ear,(5,5,7),skin)
        arc('Inner ear',ear+4*N,2.4,3,1.1,walnut,.13*pi,1.11*pi,steps=7)
        if post:
            stud(ear-6*U+4*N,3.3)
        v=head+X*(9*s+3*turn_side)+U*1.5+19*N
        eye(v,5.45,1,milk,teal)
        sweep('Brow',[v+6*N+X*s*x+U*y for x,y in [(-5,7),(-1,10),(4,10),(8,8)]],
              [1.4,2.3,1.9,.4],hair)
        if post:
            frame=v+N*10-U*3
            arc('Reading glasses',frame,8.3,6.5,1.1,gold,steps=20)
            fillet('Glint',frame+N,(-5,-3),(-3,-1),.85,milk)
            sweep('Temple',[frame+s*8*X,ear+U*4],1.2,brass)
            fillet('Smile line',v+N*4,(-1,-10),(3,-8),.7,walnut)
        else:
            for i in range(2):
                sweep('Temple curls',[ear+6*U+N*i*4,ear+10*U+N*(6+i*4),ear+7*U+N*(8+i*4)],
                      [4.5,3.8,1.3],hair)
    bridge=head+N*24+X*(turn_side*4)
    orb('Nose',bridge-U*4,(4.4,5.3,4.8),skin,13,8,tilt=-radians(29))
    if post:
        arc('Nosepiece',bridge+6*N-U*2,2,1.6,1.1,gold,.04*pi,.96*pi,steps=10)
    arc('Smile',bridge-U*9-N*2,8.2,4.6,1.13,walnut,1.16*pi,1.9*pi,steps=13)
    fillet('Lower lip',bridge-N*3,(-1,-16),(4,-16),.8,parchment)


def inspector():
    p=mark(89,136)
    skin=finish('Chestnut','b56543',.035,.6,.055)
    wool=finish('Smoky herringbone','423849',.05,.69)
    boot=finish('Bottle black','201e2a',.19,.33)
    footfall(p,11,16,25,'Inspector heel')
    for s in sides:
        a=p+X*11*s
        box('Laced boot',a+8*Z,(15,25,12),boot,3.5)
        turn('Spat',a,[(8,7),(7,13),(8,21),(9,25)],silver,14)
        for z in (11,15,19):
            button('Spat button',a+Z*z+X*5*s-Y*6,1.35,1.4,brass,-Y,8)
        turn('Striped trouser',a,[(8,18),(9,22),(8,27),(9,36),(10,49)],wool,14)
        curve('Pressed seam',a,[(2,-8,20),(2,-7,29),(2,-9,42)],1,brass)
    trunk=p+Z*60
    turn('Double breasted coat',p,[(26,29),(27,32),(19,51),(23,74),(18,82),(12,85)],
         midnight,18,depth=.74)
    turn('Woven waistcoat',p,[(19,43),(20,58),(22,72)],wool,18,depth=.81)
    for s in sides:
        a=trunk+N*19
        relief('Ulster lapel',a,[(19*s,16),(8*s,20),(0,-3),(15*s,6),(12*s,8),(20*s,9)],4,
               wool,1)
        fillet('Piped edge',a+3*N,(8*s,19),(0,-3),1.1,gold)
        for i in range(3):
            stud(a+3*N+s*5*X-U*(6+i*6),1.7)
        a=trunk+Z*17
        relief('Shirt collar',a+12*N,[(9*s,7),(15*s,1),(7*s,-8),(0,-2)],4,ivory,.7)
        orb('Silk bow',a+s*7*X+18*N-U*2,(7,4,5),wax)
    stud(trunk+Z*17+22*N-2*U,3.7,silk)
    # A bound notebook under the left arm. The brass clip and red pencil
    # sit above the cover rather than competing with the docket screen.
    a=trunk-X*18+Z*10
    b=trunk-X*25-8*Z-6*Y
    sweep('Left sleeve',[a,b,b-9*Y+5*X],[10,9,7],midnight,11)
    book=b+7*X+N*9-U*3
    box('Evidence book',book,(20,11,26),walnut,1.6,tilt=-radians(29))
    box('Index pages',book+N*6,(19,4,25),ivory,.7,tilt=-radians(29))
    box('Notebook cover',book+N*9,(20,3.5,26),teal,1,tilt=-radians(29))
    fillet('Marker',book+N*11,(7,-10),(7,13),1.6,wax)
    diamond('Detective seal',book+12*N,4,gold)
    palm(book-6*X-U*6+N*12,parchment,5.7)

    a=trunk+19*X+11*Z
    b=a+9*X-17*Z-4*Y
    sweep('Right sleeve',[a,b],[10,8],midnight,12)
    button('Elbow plate',b,7,9,wool)
    joint('mirror',b)
    hand=b+7*X+U*19+N*29
    sweep('Wrist',[b,hand],[8,6],midnight,12)
    stripe(hand-6*U-6*N,7,(hand-b).normalized())
    palm(hand,parchment,6.9)
    q=hand+U*27+N*8+X*2
    sweep('Mirror handle',[hand-10*U+7*N,q-9*U],3.2,brass,10)
    stud(hand-10*U+10*N,3)
    button('Mirror case',q,14,7,brass)
    button('Silver glass',q+4*N,11,4,sky)
    arc('Mirror bead',q+6*N,12.2,12.2,1.35,gold)
    for x in (-3,2):
        fillet('Reflection',q+6.2*N,(x-3,5),(x+3,-5),1.25,milk if x<0 else mint)
    q=p+Z*109-Y*2
    joint('bowler',q-15*Z)
    official_face(q,skin,ink,False)
    # Two small waxed whiskers below the nose.
    for s in sides:
        sweep('Moustache',[q+N*25+X*s*x+U*y for x,y in [(0,-8),(6,-8),(10,-10),(14,-7)]],
              [1.8,2.9,1.7,.42],ink)
    hat=q+19*U
    turn('Felt bowler',hat,[(25,-1),(27,5),(26,16),(23,22),(12,26),(4,26.7)],boot,22,U,.93)
    button('Turned brim',hat,33,4.2,wool,U,24)
    arc('Brass welt',hat+U,32,32,1.05,brass,a=X,b=N)
    turn('Silk ribbon',hat,[(27,3),(27.8,4),(27.8,9),(26.9,10)],teal,22,U,.94)
    diamond('Inspector badge',hat+X*12+6*U+25*N,5.4,gold)
    diamond('Watch glass',hat+X*12+6*U+27*N,3.1,sky)
    program({
        'Stand':{'bowler':[(4,-4,4),(1,2,2)],'mirror':[(2,-2,1),(0,1,0)]},
        'Reflect':{'bowler':[(1,7,15),(1,5,8)],'mirror':[(14,-10,-8),(10,-6,-4)]},
    })


def postmistress():
    # A silver ponytail tied with postal red, narrow half-glasses and a
    # field satchel. The seal on the letter is decorative in both poses.
    p=mark(172,136)
    skin=finish('Sunlit cheek','d88c57',.04,.56,.05)
    hair=finish('Silver hair','ebd5ac',.12,.45,.13)
    coat=finish('Postern blue','245466',.14,.46)
    boot=finish('Oxblood leather','692924',.12,.43)
    footfall(p,12,16,27,'Postal sole')
    for s in sides:
        a=p+X*s*12
        box('Dress boot',a+7*Z,(15,26,10),boot,3.6)
        orb('Brogue',a-Y*8+Z*7,(8,8,5.5),walnut)
        turn('Gaiter',a,[(8,8),(7,16),(9,27),(9,31)],boot,16)
        stripe(a+Z*18,9,Z)
        stud(a+Z*18-9*Y,2.7)
    turn('Postal coat',p,[(28,25),(29,29),(23,39),(18,53),(22,70),(25,78),(15,85)],
         coat,22,depth=.78)
    turn('Hem',p,[(28.8,25),(29.8,27),(29.5,30)],teal,22,depth=.79)
    arc('Binding',p+29*Z,28.8,23,1.3,gold,b=Y)
    button('Belt',p+Z*48,20.7,6,walnut,Z)
    stud(p+48*Z-21*Y,4.1)
    top=p+79*Z
    turn('Neck',top,[(10,-6),(10,14),(14,18)],skin,14)
    for s in sides:
        q=top+14*N-9*U
        relief('Jacket lapel',q,[(15*s,13),(24*s,3),(18*s,3),(21*s,-3),(3*s,-17),(8*s,-2)],
               4,teal)
        sweep('Postal piping',[q+x*X*s+y*U+2*N for x,y in [(16,12),(8,-1),(4,-13)]],1.25,gold)
        relief('Starched collar',q+4*N,[(13*s,12),(17*s,7),(6*s,-6),(0,0)],4,ivory)
        relief('Cravat',q+7*N,[(0,2),(9*s,6),(6*s,0),(0,-4)],3,wax)
    stud(top+25*N-12*U,2,gold)
    strap=top-18*Y
    sweep('Satchel strap',[strap+x*X+z*Z for x,z in [(19,0),(14,-8),(-19,-36)]],3.7,walnut)
    diamond('Slide',strap+X*9-14*Z+4*N,5.5,gold)
    diamond('Leather inset',strap+X*9-14*Z+6*N,3,walnut)
    bag=p-24*X-14*Y+41*Z
    box('Satchel',bag,(28,19,25),walnut,4.2)
    box('Gusset',bag-9*Y,(27,7,20),boot,2.8)
    box('Flap',bag-11*Y+7*Z,(29,7,11),copper,3)
    stud(bag-15*Y+2*Z,4)
    for x in (-9,9):
        stud(bag-14*Y+8*Z+X*x,1.6)
    a=top-21*X-Z*5
    b=a-11*X-21*Z-3*Y
    hand=b+4*X-19*Y+8*Z
    sweep('Resting sleeve',[a,b,hand],[11,9,8],coat,12)
    stripe(hand+6*Y-2*Z,8.5,(hand-b).normalized())
    palm(hand,ivory,7)

    a=top+20*X-Z*5
    b=a+10*X-20*Z-5*Y
    sweep('Delivery sleeve',[a,b],[10,8.3],coat,11)
    orb('Elbow',b,(8.3,8.3,8.3),coat)
    joint('letter',b)
    at=b+X*9+9*Z-19*Y
    sweep('Forearm',[b,at],[8,7],teal,11)
    stripe(b.lerp(at,.8),8.6,(at-b).normalized())
    palm(at,ivory,7.4)
    q=at+7*X+N*7+11*U
    box('Letter',q,(42,5,27),ivory,1.4,tilt=-radians(29))
    for s in sides:
        fillet('Back fold',q+N*2.5,(20*s,12),(0,-2),1.05,brass)
        fillet('Corner fold',q+N*2.5,(20*s,-12),(6*s,1),.9,brass)
    button('Wax',q+N*4,6.4,4,wax)
    diamond('Post seal',q+N*6.5,3.4,gold)
    orb('Thumb',at+N*11,(4,4,6),milk,11,8,lean=.55)

    q=p+Z*109
    joint('spectacles',q-15*Z)
    official_face(q,skin,hair,True)
    for j in range(4):
        sweep('Silver fringe',[q+x*X+y*U+N*(13+j*2) for x,y in
                               [(11,23-j),(3,19-j),(-12,15-j),(-18,7-j*3)]],
              [6,5,4,1],hair if j%2 else silver,9)
    for j in range(4):
        sweep('Ponytail',[q+V((x-j*2,y+2*j,z)) for x,y,z in
                          [(-14,11,9),(-27,13,7),(-33,8,-9),(-32,3,-23),(-39,1,-29)]],
              [8,11,8,5.5,.7],silver if j%2 else hair,10)
    tie=q+V((-37,1,-19))
    for s in sides:
        relief('Hair ribbon',tie+N*5,[(0,0),(s*10,6),(s*10,-5),(s*4,-3),(s*6,-10)],
               3,wax)
    stud(tie+8*N,3.5)
    top=q+19*U
    axis=(U-.17*X).normalized()
    turn('Peaked cap',top,[(24,0),(28,4),(33,13),(31,17),(18,21),(4,21)],teal,22,axis,.8)
    turn('Postal band',top,[(25,-1),(29,2),(30,7),(29,8)],gold,22,axis,.8)
    orb('Peak',top+20*N-U,(26,13,3),midnight,18,8,tilt=-radians(29),lean=-.17)
    seal=top+7*X+29*N+5*U
    button('Postal crest',seal,8.5,4,brass)
    button('Cloisonne',seal+2*N,7,3,teal)
    relief('Letter badge',seal+4*N,[(-5,3),(5,3),(5,-3),(-5,-3)],1.3,milk)
    for s in sides:
        fillet('Fold',seal+4.7*N,(5*s,3),(0,-1),.65,brass)
    program({
        'Stand':{'spectacles':[(4,3,9),(0,1,3)],'letter':[(1,5,1),(0,-1,0)]},
        'Receive':{'spectacles':[(7,7,14),(2,4,8)],'letter':[(-19,-18,14),(-13,-16,8)]},
    })


performances={'CH20':swift,'CH21':keeper,'CH22':chainwright,
              'CH23':diver,'CH24':inspector,'CH25':postmistress}
