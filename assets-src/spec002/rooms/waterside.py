# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Waterfront stations, built by workshops.py -- C04, C05 or C06.

Each room uses a 20 m survey. Drawing units are 1/60 m. West and east
refer to the game camera. Contacts are in the horizontal deck plane.
"""
from math import cos, pi, radians, sin, tau
from mathutils import Vector as V
X, Y, Z = V((1,0,0)), V((0,1,0)), V((0,0,1))


def plan(w):
    """Tool columns, four foot marks, cast seats and the magnifier."""
    if w.code == 'C04':
        return ((225,552,952),
                [(808,418,-1),(747,443,-1),(309,444,-1),(965,403,1)],
                {'CH02': w.ground(190,375), 'CH12': w.ground(315,355,22),
                 'CH13': w.ground(1100,418)}, (w.face(552,337,42),4.1))
    if w.code == 'C05':
        return ((418,554,690),
                [(907,419,-1),(823,453,-1),(287,450,-1),(1020,424,1)],
                {'CH14': w.ground(182,386), 'CH15':w.face(1024,143,97)},
                (w.face(554,313,79),9.28))
    return ((344,588,832),
            [(1001,416,-1),(700,434,1),(469,434,-1),(928,428,1)],
            {'CH16': w.ground(1076,366),'CH17':w.ground(156,381)},
            (w.face(588,219,93),5.1))


def switch(w, title, show=False):
    collection = w.section(w.code+'_switch_'+title)
    collection.hide_render = collection.hide_viewport = not show


def footing(w, name, p, width, depth):
    part = w.marker('contact_'+name,p,'CIRCLE',.15)
    part['contactWidth'] = width
    part['contactDepth'] = depth


def ball(w, title, p, scale, mat, rings=8, n=16, axis=Z):
    # A turned form with real curvature rather than a billboard.
    rv = [(max(.016,sin(pi*i/rings)),-cos(pi*i/rings)) for i in range(rings+1)]
    node = w.lathe(title,p,rv,mat,n,axis)
    # Apply the shape to the mesh, leaving transforms clean for editing.
    for vertex in node.data.vertices:
        for j in range(3):
            vertex.co[j] *= scale[j]
    return node


def bend(w, p, radius, start, end, r, mat, right=X, up=Z, rings=16):
    w.sweep('Return elbow',[p+radius*(cos(t)*right+sin(t)*up)
            for t in (start+(end-start)*i/rings for i in range(rings+1))],r,mat,8)


def lantern(w,x,row,y,r,mat=None):
    p=w.face(x,row,y)
    w.pipe('Lantern drop',p+Z*1.6*r,p+Z*364,2.2,mat or w.ink,8)
    w.barrel('Cable fitting',p+Z*2*r,5.6,9,w.bright,bevel=1.5)
    w.cage(p,r)


def gantry(w):
    w.section('21 · Deck standards and maintenance galleries')
    left=w.code=='C04'
    col=w.teal if w.code=='C05' else w.iron
    for k in (-1,1):
        p=V((600+568*k,17 if left else 38,0))
        w.support(p,465,col)
        w.pipe('Brass standard',p-k*23*X+Y*3,p-k*23*X+Z*458,4.4,w.rust)
        for z in range(20,435,68):
            w.barrel('Standoff',p-k*23*X+Z*z,8,7,w.bright,bevel=1)
        h=238 if left else 268
        q=p+h*Z-31*Y-k*33*X
        w.beam('Lamp bracket',p+h*Z+Z*39,q+Z*39,6,6,w.brass,1.1)
        w.pipe('Suspension',q+Z*38,q+Z*24,2.6,w.bright,6)
        w.cage(q,14)
        w.beam('Cornice brace',p+Z*305,p-k*109*X+Z*418,13,14,w.ink,2)
        w.beam('Cornice fillet',p+Z*305-Y*8,p-k*109*X+Z*418-Y*8,3,4,w.brass)
        w.block('Brace shoe',p+Z*326,(41,48,36),w.iron,4)
        w.stud(p-24*Y+326*Z,5)
    a=V((20,36,433))
    w.girder(a,a+1160*X,46,26,w.ink)
    for z in (414,449):
        w.pipe('Gallery main',V((0,116,z)),V((1200,116,z)),7,w.rust)
        for x in range(0,1200,75):
            w.barrel('Socket',V((x,116,z)),10,6,w.brass,X,10)
    for i in range(3):
        p=w.face(-30,14+i*26,434+i*50)
        w.line(p,p+X*1270+(i-1)*88*Z,46+i*7,4-i,w.ink if i!=1 else w.brass)


def pennant(w,p,paint,width=52,height=70):
    a=width/2
    vs=[(-a,0,0),(a,0,0),(a*.93,-5,-height),(0,-9,-height+14),(-a*.93,-5,-height),
        (0,-4,-18)]
    w.mesh('Swallowtail',p,vs,[(5,i,(i+1)%5) for i in range(5)],paint)
    w.beam('Gilt border',p-a*X-5*Y-Z*height*.57,p+a*X-5*Y-Z*height*.57,3,3,w.bright)
    w.block('House mark',p-Y*7-Z*height*.315,(12,2,12),w.paper,1).rotation_euler.y=pi/4
    w.block('Swatch clip',p-3*Y,(6,7,18),w.brass,.9)

def cap(w,p,r,color,band,material):
    w.lathe('Service cap · rolled brim',p,[(r*.72,-3),(r,1),(r*1.08,7),
            (r,13),(r*.9,16),(r*.46,19),(r*.12,20)],color,24,w.UP)
    w.lathe('Shako band',p,[(r*.77,-2),(r*.9,2),(r*.98,6)],band,24,w.UP)
    ball(w,'Visor',p+w.VIEW*(r*.65)-w.UP*2,(r*.76,r*.42,3.7),w.night)
    q=p+w.VIEW*r+w.UP*5
    w.barrel('Gilt badge',q,8,4,w.bright,w.VIEW,8,.95)
    w.barrel('Cabochon',q+w.VIEW*2,5,4,material,w.VIEW,8,.75)


def seal(w, p):
    """She holds the tide book in her flippers. Reserve this figure as a
    single detachable group for the articulated resident production pass."""
    w.section(w.code+'_resident_CH02')
    footing(w,'CH02',p,48,28)
    up=w.UP
    n=w.VIEW
    grey=w.finish('Steel-grey fur','7d9799',.03,.62)
    belly=w.finish('Seal ivory','f4d7a8',.04,.7)
    w.lathe('Roost',p,[(45,0),(47,2),(44,5)],w.night,28)
    w.barrel('Brass lip',p+4*Z,45,3,w.bright,Z,32,1)
    # Pear-shaped trunk and individual tapering flippers.
    w.lathe('Seal mantle',p,[(18,4),(33,8),(39,19),(39,32),(34,50),(25,58),(19,62)],grey,24)
    ball(w,'Cream ruff',p-23*Y+31*Z,(28,18,23),belly)
    for k in (-1,1):
        t=p+k*33*X+34*Z
        w.sweep('Fore flipper',[t-8*X*k+5*Z,t+6*k*X+3*Z,t+11*X*k-14*Y,
                t+7*X*k-27*Y-3*Z,t-3*X*k-39*Y-7*Z,t-20*X*k-42*Y-9*Z],
                [12,12,11,10,8,2],grey,12)
    w.barrel('Scarf roll',p+57*Z,29,10,w.scarf,Z,20,2.4)
    w.barrel('Scarf edge',p+59*Z,29.2,2,w.bright,Z,20)
    for k in (-1,1):
        q=p+54*Z-29*Y
        w.beam('Neckerchief',q,q-14*Z-6*Y+k*7*X,8,4,w.scarf,1.5)
    head=p+Z*84
    ball(w,'Seal head',head,(38,30,32),grey,12,28)
    for k in (-1,1):
        eye=head+17*X*k+n*25+6*up
        ball(w,'Hazel iris',eye,(7.2,6.9,8),w.ink)
        ball(w,'Wide pupil',eye+n*3,(6,6,7.2),w.black)
        ball(w,'Catchlight',eye+n*8+up*2.4-X*2,(2.65,2,2.6),w.chalk,6,9)
        ball(w,'Reflected water',eye+n*8-up*2.8+X*2,(1.1,1,1.1),w.mint,5,8)
        w.sweep('Brow',[eye+up*11+k*X*a+n*(1-abs(a)*.24)-up*(a/6)**2*2 for a in (-6,0,6)],1.5,w.coal)
        q=head+n*29+9*k*X-10*up
        ball(w,'Muzzle',q,(16,11,12),belly)
        for j in (-1,0,1):
            root=q+n*9+k*X*7+up*4*j
            w.sweep('Whisker',[root,root+n*2+k*X*14+up*3*j,root+k*X*28+up*(4*j-1),
                    root+k*X*42+up*(8*j-4)], [.8,.78,.72,.45],w.chalk,5)
            ball(w,'Whisker follicle',root,(1.1,1.1,1.1),w.bark,4,6)
    nose=head+n*41-up*4
    ball(w,'Velvet nose',nose,(8,6,4.8),w.coal)
    ball(w,'Nose reflection',nose+n*5+up*1.9-X*2,(2.4,1,1.1),w.ivory,5,8)
    m=head+n*36-up*17
    w.sweep('Smile',[m+X*i+up*(i/6)**2 for i in range(-10,11,2)],1.2,w.black)
    cap(w,head+up*27,34,w.teal,w.brass,w.mint)
    # The hinged book opens toward the player's position. Both page blocks
    # turn around the same spine, leaving the writing above the lap.
    t=p-46*Y+Z*23
    for k in (-1,1):
        a=t+X*k*18
        for i,mat in enumerate((w.elm,w.paper,w.ivory)):
            item=w.block('Tide book leaf',a+Z*i*1.6,(37.7,23,2.8),mat,1)
            item.rotation_euler.y=-k*.13
        for i in range(4):
            w.block('Tide book entry',a+Z*5+(6-i*4)*Y,(25-i*2,1.3,1.2),w.bark).rotation_euler.y=-k*.13
    w.pipe('Book spine',t-Y*12,t+Y*12,2.1,w.brass)
    w.beam('Quill',t+28*X,t+54*X+Y*6+Z*55,2.6,2,w.bright)
    w.beam('Quill tip',t+43*X+Y*3+Z*39,t+55*X+Y*6+Z*57,7,4,w.paper,1.7)


def resident(w,p,loom):
    who='CH17' if loom else 'CH14'
    w.section(w.code+'_resident_'+who)
    footing(w,who,p,47,23)
    up,n=w.UP,w.VIEW
    coat=w.teal if loom else w.bark
    for k in (-1,1):
        foot=p+X*k*16
        w.barrel('Heel plate',foot+2*Z,12,4,w.coal,Z,12,1)
        w.lathe('Brass gaiter',foot,[(13,3),(14,7),(10,10),(7,13),(7,29)],w.brass,14)
        w.barrel('Boot cuff',foot+16*Z,10,6,w.bright,Z,12,1.5)
        w.barrel('Knee joint',foot+19*Z,6,20,w.ink,-Y,14)
        w.stud(foot+19*Z-10*Y,3)
    w.lathe('Lined coat',p,[(32,23),(33,27),(26,53),(30,62),(22,67),(17,70)],coat,16)
    w.barrel('Piping',p+27*Z,33,3,w.bright,Z,16)
    w.barrel('Neck joint',p+70*Z,16,14,w.coal,Z,12)
    for k in (-1,1):
        w.beam('Lapel',p-26*Y+14*X*k+64*Z,p-29*Y+44*Z,6,2,w.bright,.6)
        if loom:
            v=p+k*19*X+3*Y+Z*58
            for large in (True,False):
                # Thin arched wings with modeled veins and oval punched eye.
                t=v+(20 if large else -15)*Z
                direction=(X*k*.86+up*(.48 if large else -.38)).normalized()
                side=(up*.86-X*k*(.48 if large else -.38)).normalized()
                wing=49 if large else 36
                outline=[t+direction*wing*(1+cos(i*tau/20))*.55+side*wing*.36*sin(i*tau/20)
                         for i in range(20)]
                middle=t+direction*wing*.57-8*n
                w.mesh('Fan membrane',middle,[V((0,0,0)),*[a-middle for a in outline]],
                       [(0,i+1,1+(i+1)%20) for i in range(20)],w.water if large else w.teal)
                w.sweep('Wing frame',outline+[outline[0]],2,w.bright,6)
                w.sweep('Wing vein',[t+direction*3,t+direction*wing*.54-6*n,t+direction*wing],1.3,w.brass,6)
                if large:
                    w.barrel('Wing spot',middle+n*5,7,2,w.bright,n,12)
                    w.barrel('Wing pupil',middle+n*7,3,2,w.ink,n,12)
    for k in range(3):
        w.stud(p-(32-k*1.4)*Y+(30+k*6)*Z,1.6)
    head=p+Z*94
    if loom:
        ball(w,'Mask',head,(34,29,30),w.ink,10,24)
        for k in (-1,1):
            q=head+up*13+X*18*k
            end=q+up*25+X*16*k
            w.sweep('Antenna',[q,q+up*17+X*4*k,end],2,w.ink)
            ball(w,'Copper bulb',end,(4.2,4,4.2),w.bright)
            eye=head+n*22+X*17*k
            for offset,radius,mat in [(0,18,w.ink),(3,16,w.bright),(6,13,w.verdigris)]:
                w.barrel('Compound eye bezel',eye+n*offset,radius,5,mat,n,20,1.5)
            ball(w,'Faceted eye',eye+n*8,(11,10,11),w.water)
            ball(w,'Onyx iris',eye+n*15+X*2,(6,5.5,9),w.ink)
            ball(w,'Spark',eye+n*20+X*3+up*4,(3,3,3),w.chalk)
        w.block('Crest',head+n*23+up*19,(10,8,10),w.bright,1).rotation_euler.y=pi/4
        w.sweep('Proboscis',[head+n*24-up*13,head+n*36-up*16,head+n*32+X*6-up*22,
                head+n*27+X*8-up*18],[5,3.8,2,1],w.bright)
    else:
        w.barrel('Brass head',head,36,51,w.brass,up,22,5)
        for k in (-1,1):
            w.barrel('Ear disc',head+36*k*X,10,9,w.rust,k*X,12,1)
        w.block('Blackened visor',head+n*26,(66,19,32),w.ink,6).rotation_euler.x=-radians(29)
        for k in (-1,1):
            eye=head+12*k*X+n*37
            w.sweep('Hot eye',[eye+X*(j-3)*2+up*(3-(j-3)**2*.8) for j in range(7)],2.5,w.glass)
        cap(w,head+up*21,37,w.teal,w.rust,w.glass)
        # Orange and blue leather apron and wheel key.
        w.block('Apron',p-29*Y+40*Z,(31,6,27),w.indigo,2.7)
        w.block('Pocket',p-32*Y+39*Z,(20,3,19),w.scarf,1)
        w.beam('Long key',p-29*X-40*Y+32*Z,p+47*X-Y*40+76*Z,11,6,w.bright,1)
        bend(w,p+47*X-Y*40+76*Z,9,0,tau,3.6,w.indigo)
    for k in (-1,1):
        joint=p+X*k*29+55*Z
        palm=p+X*k*(23 if loom else 27)+Z*(45 if loom else (34 if k<0 else 61))-Y*38
        elbow=joint+X*k*8-Y*12-Z*(11 if k<0 else 3)
        ball(w,'Shoulder',joint,(11,10,11),w.brass)
        w.pipe('Upper arm',joint,elbow,7,coat)
        ball(w,'Elbow',elbow,(8,8,8),w.zinc)
        w.pipe('Forearm',elbow,palm,7,w.iron)
        ball(w,'Cupped hand',palm,(9,10,11),w.bright)
        for j in range(3):
            ball(w,'Finger',palm-X*k*6-Y*7+Z*(j-1)*4,(6,4,2.7),w.brass,5,8)
    if loom:
        w.block('Ticket',p-42*Y+45*Z,(34,3,27),w.paper,1)
        for j in range(3):
            w.block('Warp',p-44*Y+(40+5*j)*Z,(22,1,2),w.ink)

def skiff(w,p,size,paint):
    # Build a lapped hull over curved stations on the keel.
    def point(i,k,top):
        t=i/6
        return X*size*(t*(.74+.26*top))+Y*k*size*(1-abs(t)**2)*(.12+top*.14)+Z*size*(.04+top*.23+.1*t**4)
    for k in (-1,1):
        for row in range(3):
            vs=[point(i,k,j/3) for i in range(-6,7) for j in (row,row+1)]
            w.mesh('Clinker',p,vs,[(i,i+1,i+3,i+2) for i in range(0,24,2)],(w.rust,paint,w.brass)[row])
        w.sweep('Gunwale',[p+point(i,k,1) for i in range(-6,7)],size*.029,w.bright)
    for x in (-.5,-.25,0,.25,.5):
        w.block('Boat seat',p+size*V((x,0,.19)),(.2*size,.37*size,.06*size),w.elm,1)


def shore(w):
    w.section('25 · Moored beneath the switches')
    # The quay has a low skyline, a real water surface, two separate
    # supported landings and a crossing line of reflected lamp fragments.
    ripples=w.finish('Estuary','134349',.26,.52,.1)
    shoal=w.finish('Ebb','225459',.17,.45,.21)
    fog=w.finish('River blue','296367',.12,.34,.14)
    for j in range(14):
        vs=[]
        for i in range(26):
            x=56*i-80
            for v in (j,j+1):
                vs.append((x,98+38*v,-32+2*sin(i*3+v*4)+sin(i*11+v)))
        w.mesh('Water at slack',V((0,0,0)),vs,[(i,i+1,i+3,i+2) for i in range(0,50,2)],(ripples,shoal,ripples,fog)[j%4])
    for i in range(316):
        a=V((w.rng.uniform(-20,1220),w.rng.uniform(125,633),-28))
        tint=w.rng.choice([w.water,shoal,fog,w.verdigris,w.zinc])
        if min(abs(a.x-k) for k in (120,325,845,1060)) < 32:
            tint=w.rng.choice([w.bright,w.glass,w.paper,w.rust])
        w.block('Wavelet',a,(w.rng.uniform(5,39),w.rng.uniform(1,4),1),tint)
    w.girder(w.face(6,92,640),w.face(1200,92,640),16,34,w.iron)
    for x in [137,394,773,1067]:
        w.support(V((x,589,-39)),260,w.ink)
    for x,label in ((225,'PEER P2'),(952,'GATEWAY P3')):
        a=V((x,433,0))
        w.block('Landing',a,(239,108,15),w.elm,3)
        for side in (-1,1):
            f=a+side*109*X-49*Y
            w.lathe('Mooring shoe',f,[(15,-33),(16,-19),(11,-9),(9,0),(8,67),(9,73)],w.ink)
            for z in (0,43,62):
                w.barrel('Ferrule',f+Z*z,10,5,w.bright,Z,12,1)
            w.cage(f+Z*86,10)
            m=f+side*75*X-Y*298+Z*4
            w.line(f+43*Z,m+Z*18,32,3,w.brass)
            w.barrel('Quayside bollard',m,12,34,w.iron,Z,12,2)
            w.barrel('Bollard cap',m+14*Z,17,6,w.bright,Z,12,2)
        for i in range(10):
            w.stud(a-X*106+X*i*24-Y*54,2.5)
        if label=='PEER P2':
            w.block('Harbour master’s cabin',a+54*Z+Y*4,(152,71,89),w.teal,4)
            for j in range(-2,3):
                q=a+j*X*27+60*Z-33*Y
                w.block('Window',q,(20,8,56),w.window,3)
                w.block('Mullion',q-6*Y,(2,3,56),w.elm)
                w.block('Rail',q+8*Z-6*Y,(21,3,3),w.elm)
            for k in (-1,1):
                w.beam('Veranda post',a+k*72*X-40*Y,a+k*72*X+111*Z-40*Y,12,12,w.brass,1.3)
            top=a+Z*99
            w.lathe('Ferry roof',top,[(101,0),(101,7),(60,22),(36,39),(7,53)],w.rust,10,Z,False)
            for i in range(10):
                d=X*cos(i*tau/10)+Y*sin(i*tau/10)
                w.sweep('Copper rib',[top+101*d+7*Z,top+60*d+22*Z,top+36*d+39*Z,top+53*Z],2,w.bright)
            w.barrel('Roof pin',top+Z*55,4,21,w.brass)
            w.cage(top+Z*73,8)
        else:
            for k in (-1,1):
                w.barrel('Gate pier',a+78*X*k+44*Z,13,88,w.teal,n=16,bevel=2)
                for z in (18,70,85):
                    w.barrel('Weld',a+78*X*k+Z*z,15,7,w.brass,n=16,bevel=1.4)
            for rad,depth,r,mat in ((78,0,14,w.iron),(92,-2,4,w.bright),(64,-4,4,w.brass)):
                w.arch(a+86*Z+Y*depth,rad,mat,r)
            for i in range(13):
                q=a+86*Z-13*Y+(X*cos(pi*i/12)+Z*sin(pi*i/12))*78
                w.stud(q,3)
            for i in range(9):
                x0=(i-4)*14
                w.pipe('Portcullis',a+X*x0+80*Z,a+X*x0+Z*(86+(64**2-x0**2)**.5),2.7,w.ink)
            w.cage(a+190*Z,9)
        for k in (-1,1):
            w.beam('Sign arm',a-47*Y+84*Z+65*k*X,a-101*Y+84*Z+65*k*X,5,6,w.brass,1)
        w.plaque(a-Y*101+84*Z,162 if x==225 else 185,29,label)
    skiff(w,V((939,304,-32)),58,w.teal)
    w.section('26 · The brass bell buoy')
    b=V((315,268,-34))
    for r,z,h,m in [(36,9,13,w.rust),(33,20,9,w.bright),(24,27,5,w.night)]:
        w.barrel('Buoy float',b+Z*z,r,h,m,Z,20,2)
    w.arch(b+Z*50,17,w.chain,3,0,pi)
    for k in (-1,1):
        w.pipe('Bell stay',b+17*k*X+Z*25,b+17*k*X+Z*50,3,w.iron)
    w.lathe('Tide bell',b+Z*48,[(12,0),(12,3),(8,6),(6,13),(3,16)],w.brass,18)
    ball(w,'Clapper',b+45*Z,(3.5,3.5,4),w.bright)
    for scale in (45,57):
        bend(w,b+Z*7,scale,-pi+.36,-.36,1.5,w.mint,X,Y)


def packet(w,p,width):
    h=width*.48
    w.block('Envelope',p,(width,7,h),w.paper,2)
    for k in (-1,1):
        w.beam('Gum seam',p+k*width*.48*X+h*.46*Z-4*Y,p-.11*h*Z-4*Y,3,2,w.chain)
        w.beam('Corner seam',p+k*width*.48*X-h*.46*Z-4*Y,p-.22*k*width*X-4*Y,2,2,w.bark)


def seal_press(w):
    w.section('30 · Tide press')
    p=V((552,76,0))
    footing(w,'press',p,179,94)
    q=w.plinth(p,155)
    for k in (-1,1):
        a=q+X*119*k
        w.lathe('Hydraulic yoke',a,[(23,0),(23,12),(18,20),(14,32),(12,191),
                (16,195),(17,221),(12,234)],w.iron,18)
        for z,r in [(13,22),(37,19),(179,19),(216,19),(227,15)]:
            w.barrel('Oiled ring',a+z*Z,r,8,w.brass,n=24,bevel=2)
        w.barrel('Hydraulic sleeve',a+109*Z,16,144,w.bright,n=16,bevel=2)
        w.sweep('Pressure line',[a+35*Z,a+35*X*k+35*Z,a+46*X*k+45*Z,a+46*X*k+119*Z,
            a+36*X*k+128*Z,a+128*Z],6,w.rust)
        w.cage(a+Z*250,11)
        w.block('Guide shoe',a+207*Z-18*Y,(23,21,31),w.teal,3)
        w.stud(a+207*Z-29*Y,6)
    w.block('Press head',q+Z*205,(241,64,34),w.ink,4)
    w.block('Brass flange',q+Z*191,(210,68,8),w.brass,2)
    w.block('Upper bed',q+Z*208+35*Y,(206,18,19),w.teal,4)
    plate=q+Z*201-39*Y
    r=w.porthole(plate,46,w.night)
    for i in range(15):
        t=(.1+.8*i/14)*pi
        a=cos(t)*X+sin(t)*Z
        w.beam('Pressure index',r+a*(24+i%2*4),r+a*32,2.6,2,w.paper)
    w.beam('Pressure needle',r-4*Y,r-4*Y+16*X+Z*18,4,3,w.glass)
    w.dial(r-5*Y,6,w.brass)
    w.cog(q+160*Z+X*81-46*Y,22)
    lever=q+Z*135+126*X-29*Y
    w.dial(lever,19,w.ink)
    w.dial(lever-Y*4,14,w.bright)
    w.beam('Hand press',lever-Y*9,lever+48*X+99*Z-Y*9,10,8,w.rust,2)
    ball(w,'Handle',lever+48*X+99*Z-Y*9,(14,14,14),w.scarf)
    w.barrel('Stamping piston',q+Z*152,19,73,w.brass,n=20,bevel=2)
    w.barrel('Seal sleeve',q+Z*160,24,22,w.iron,n=20,bevel=2)
    w.block('Stamp mouth',q+Z*118,(124,62,18),w.bright,4)
    for k in range(13):
        w.block('Stamp tooth',q+X*(k-6)*8-Y*4+106*Z,(5,52,8),w.rust,1)
    skiff(w,q-18*Y,103,w.rust)
    letter=q+59*Z-14*Y
    packet(w,letter,135)
    for j,k in enumerate((-1,1)):
        w.section('32 · Dock '+str(j+2))
        w.plaque(q+X*k*77+203*Z-Y*37,51,27,('P2','P3')[j])
        switch(w,('peer','gateway')[j])
        wax=q+X*75*k-63*Y+201*Z
        w.dial(wax,21,w.red,7)
        w.dial(wax-5*Y,16,w.carmine,3)
        w.etch(wax-8*Y,('P2','P3')[j],10,w.chalk)
    switch(w,'filed')
    w.dial(letter-13*Y,22,w.red,8)
    w.dial(letter-20*Y,18,w.carmine,6)
    w.etch(letter-24*Y,'ARP',9,w.chalk)
    switch(w,'plain',True)
    w.dial(letter-13*Y,17,w.brass,5)
    w.dial(letter-18*Y,13,w.teal,6)
    w.etch(letter-22*Y,'?',11,w.ivory)
    w.section('31 · The waiting tackle')
    a=V((1052,32,0))
    footing(w,'winch',a,57,51)
    w.lathe('Capstan',a,[(51,0),(51,8),(31,19),(30,61),(40,71),(40,79)],w.ink,20)
    for j in range(8):
        w.barrel('Hemp',a+(23+j*5)*Z,32,4.7,w.elm,n=20,bevel=1.1)
    for z,r in [(10,50),(68,39),(78,42)]:
        w.barrel('Capstan collar',a+z*Z,r,5,w.brass,n=24,bevel=1)
    w.barrel('Capstan drive',a+85*Z,21,12,w.teal,Z,8,2)
    w.pipe('Winch bar',a-67*X+86*Z,a+67*X+86*Z,5,w.brass,n=10)
    w.pipe('Haul line',a-34*Y+41*Z,a-34*Y+41*Z+191*X,3,w.elm,n=8)
    lantern(w,381,128,207,12)
    lantern(w,752,116,190,12)
    seal(w,w.ground(190,375))


def seat(w,first,points):
    w.section('97 · Prop seats')
    for i,point in enumerate(points):
        w.fitting(first+i,V(point))


def furnish(w):
    w.indigo=w.finish('Woad','295077',.26,.55)
    gantry(w)
    if w.code=='C04':
        shore(w)
        seal_press(w)
        seat(w,42,[
            (319,58,110),(315,268,5),(552,62,82),(952,359,85),(315,27,45),(1019,14,83),
            (633,62,143),(224,413,123),(482,125,207),(939,304,-22),(780,198,128),
            (1097,173,162),(190,65,27)])
    elif w.code=='C05':
        dyers(w)
    else:
        tagbridge(w)

def badge(w,p,number,size=28):
    # A forged number and symbol share one enamel bed so the plate remains
    # intelligible even when two finishes appear indistinguishable.
    gold=number==10
    w.etch(p+X*20,str(number),size,w.chalk,stroke=.161)
    q=p-X*32
    if gold:
        w.dial(q,10,w.glass,2)
        for i in range(10):
            a=X*cos(tau*i/10)+Z*sin(tau*i/10)
            w.beam('Sun ray',q+a*13,q+a*18,3,2,w.glass)
    else:
        w.block('District diamond',q,(21,3,21),w.mint,1.2).rotation_euler.y=pi/4


def vat(w,x,desk):
    q=V((x,148,0))
    tag='Desk' if desk else 'Office'
    w.section('32 · '+tag+' · double-skinned vat')
    footing(w,tag,q,113,98)
    for i in range(6):
        a=tau*i/6
        p=q+(cos(a)*X+sin(a)*Y)*79
        w.lathe('Mooring shoe',p,[(19,0),(20,7),(11,13),(9,25),(16,31)],w.rust,10)
        w.barrel('Clamp',p+Z*9,19,4,w.brass,Z,12,1.3)
    w.lathe('Turned shell',q,[(63,17),(80,22),(89,31),(95,60),(98,121),
            (105,137),(107,146),(105,155),(95,155),(92,135),(88,117)],w.teal,40)
    for z,r,h,mat in [(27,89,15,w.ink),(29,92,6,w.brass),(43,96,14,w.brass),
                      (117,101,5,w.brass),(127,102,7,w.ink)]:
        w.barrel('Hammered band',q+z*Z,r,h,mat,Z,40,1.5)
    for z,r,wid,mat in [(140,104,6,w.rust),(151,104,5,w.bright),(151,95,4,w.rust),(147,92,3,w.zinc)]:
        bend(w,q+Z*z,r,0,tau,wid,mat,X,Y,42)
    for i in range(20):
        v=X*cos(tau*i/20)+Y*sin(tau*i/20)
        w.stud(q+v*96+Z*43,3.4,v)
        if abs(v.x)>.72 or v.y>0:
            w.pipe('Fluting',q+v*95+Z*53,q+v*100+115*Z,2.2,w.verdigris,n=6)
    w.plaque(q-96*Y+84*Z,146,54)
    w.barrel('Dye bed',q+Z*138,94,5,w.ink,Z,36)
    # Rear feed rises behind the housing and bends out over the surface.
    u=q+Y*88
    w.pipe('Inlet',u,u+293*Z,13,w.rust)
    bend(w,u-65*Y+309*Z,65,0,pi,13,w.brass,Y,Z,24)
    for j in (201,236,278,305):
        w.barrel('Slip collar',u+Z*j,16,8,w.ink,Z,16,1.7)
        w.barrel('Seat',u+Z*(j-5),17,4,w.bright,Z,16,1.1)
    v=u-130*Y
    w.pipe('Tap',v+Z*311,v+Z*221,13,w.rust)
    w.barrel('Tap inlet',v+Z*308,17,11,w.ink,n=16,bevel=2)
    w.barrel('Gasket',v+Z*303,18,5,w.bright,n=16,bevel=1)
    w.lathe('Shower head',v+204*Z,[(22,0),(23,6),(17,17),(15,24),(14,39)],w.brass,16)
    w.barrel('Rim',v+Z*207,25,5,w.bright,Z,16,1)
    w.barrel('Packing',v+Z*237,16,5,w.ink,Z,16,1)
    # The inlet hides behind its own fixed dock name.
    w.plaque(v+248*Z-23*Y,141,38,tag.upper())
    w.girder(q-110*X+Y*106+177*Z,q+110*X+Y*106+177*Z,24,7)
    k=-1 if desk else 1
    edge=q+k*X*120+24*Y
    w.barrel('Valve stem',edge+Z*89,8,71,w.brass,X,12,1)
    w.cog(edge+Z*90-5*Y,22)
    w.dial(edge+Z*90-20*Y,8,w.bright,5)
    w.plinth(q+Y*17+k*X*101,26)
    # Plug face recessed into the die. Both routing alternatives use the
    # identical hardware. A loose lead alone cannot imply observed delivery.
    port=q-Y*95+Z*140+k*X*83
    w.block('Socket casting',port+Y*39,(48,76,51),w.iron,5)
    w.block('Gilt escutcheon',port,(44,9,45),w.brass,4)
    w.block('Socket recess',port-Y*4,(31,9,34),w.black,3)
    for i in range(3):
        w.block('Contact finger',port+X*(i-1)*7-Y*9,(3,3,13),w.glass,.6)
    return q,port


def dye_contents(w,q,number):
    amber=number==10
    mat=w.ochre if amber else w.pool
    light=w.glass if amber else w.mint
    point=q+145*Z
    w.barrel('Luminous dye',point,91,4,mat,Z,42)
    for i in (1,2):
        bend(w,point+Z*3,33*i,.25+1.7*i,3.61+1.7*i,1.9,light,X,Y,22)
        bend(w,point+Z*3,33*i,3.98+1.7*i,5.48+1.7*i,1.7,light,X,Y,15)
    for j in range(8):
        tx=tau*j/9
        p=point+X*(17+7*j)*cos(tx)+Y*(17+7*j)*sin(tx)
        ball(w,'Bubbling enamel',p+4*Z,(6,6,4),light,5,8)
    for i in range(3):
        q0=point+Z*(50-23*i)-Y*42
        ball(w,'Drip',q0,(6,6,9),mat,6,9)
        ball(w,'Drop highlight',q0-4*Y-X*3+4*Z,(1.9,2,2),light,4,6)
    badge(w,q-107*Y+84*Z,number)


def dyers(w):
    w.section('30 · High hall of the numbered keys')
    w.ochre=w.finish('Liquid ochre','db701a',.12,.18,.78)
    w.pool=w.finish('Liquid turquoise','18969b',.16,.15,.82)
    # Copper service columns and separate upper laundry lines.
    for x in (286,822):
        a=V((x,209,0))
        w.support(a,375,w.ink)
        for z in (67,187,273):
            w.barrel('Industrial sleeve',a+Z*z,22,58,w.teal,n=16,bevel=3)
            for h in (-28,28):
                w.barrel('Sleeve lip',a+Z*(z+h),24,7,w.brass,n=16,bevel=1.6)
        w.cog(a+Z*129-22*Y,21)
    w.girder(V((276,236,277)),V((837,236,277)),34,22)
    w.plaque(V((554,189,188)),110,30,'WEST')
    for i,(left,right,count) in enumerate([(37,284,4),(824,1174,6)]):
        p=w.face(left,80,119 if i==0 else 251)
        q=w.face(right,66,157 if i==0 else 251)
        w.line(p,q,38,3,w.brass)
        for j in range(count):
            u=(j+.5)/count
            a=p.lerp(q,u)-Z*38*(1-(2*u-1)**2)
            pennant(w,a,[w.scarf,w.water,w.ochre,w.indigo,w.red][(j+i)%5],41,68+11*(j%2))
    for x in (228,554,904):
        lantern(w,x,122 if x==554 else 91,64,12)
    w.section('31 · The rack')
    for side in (-1,1):
        w.beam('Key channel',V((973+74*side,219,0)),V((973+74*side,171,214)),10,12,w.iron,1)
    w.block('Dresser',V((973,215,106)),(188,62,135),w.iron,6)
    w.block('Wood back',V((973,184,108)),(177,12,121),w.elm,4)
    w.block('Key rail',V((973,177,146)),(182,14,12),w.brass,2)
    w.plaque(V((973,169,211)),165,33,'SPARES')
    for i in range(4):
        p=V((913+40*i,154,133))
        w.pipe('Hook',p+27*Y,p-2*Y,4,w.ink)
        w.dial(p-Y*6,5,w.bright,4)
        bend(w,p-Z*11,13,0,tau,3.6,w.bright if i%2 else w.brass,Y*.36+X*.92,Z,20)
        w.barrel('Long stem',p-Z*42,3.8,36+i*3,w.brass,Z,8)
        for j in range(i%3+1):
            w.block('Ward',p-Z*(59+i+j*6)+5*X,(12,7,4),w.bright,.8)
    q=V((160,209,0))
    for i in (-1,1):
        w.barrel('Fabric rack',q+64*X*i+75*Z,7,150,w.iron,n=10,bevel=2)
        w.barrel('Fabric cap',q+64*X*i+149*Z,10,9,w.brass,n=10,bevel=2)
    for i in range(4):
        w.barrel('Bolted linen',q+(i-1.5)*29*X+85*Z,15,111,[w.red,w.indigo,w.bright,w.teal][i],n=14,bevel=2)
    left,a=vat(w,418,True)
    right,b=vat(w,690,False)
    for swapped in (False,True):
        switch(w,'swapped' if swapped else 'original',not swapped)
        dye_contents(w,left,20 if swapped else 10)
        dye_contents(w,right,10 if swapped else 20)
    for k,port in [(-1,a),(1,b)]:
        switch(w,'desk' if k==-1 else 'office',k==-1)
        w.block('Plug',port-21*Y,(31,31,31),w.ink,5)
        w.block('Shoulder',port-Y*32,(32,11,26),w.brass,3)
        w.barrel('Flex joint',port-41*Y,9,16,w.night,Y,12,2)
        wire=[port-Y*46,port-Y*63,port-Y*75-12*Z,port-Y*79-k*13*X-44*Z,
              port-Y*80-k*36*X-68*Z,port-Y*79-k*56*X-77*Z,port-Y*72-k*73*X-70*Z]
        w.sweep('Supply lead',wire,6,w.ink)
        for j in range(1,6):
            w.barrel('Braid',wire[j],6.6,6,w.bright,wire[j+1]-wire[j-1])
    resident(w,w.ground(182,386),False)
    seat(w,55,[(963,156,134),(1063,160,77),b,(554,119,238),(852,170,154),
               left+140*Z,(347,66,20),(1038,79,49),(554,233,188),
               (160,188,144),(816,90,218),(290,43,41)])

def stanchion(w,x,side,k):
    w.section('33 · '+side+' stencil tower')
    p=V((x,71,0))
    footing(w,side,p,171,140)
    q=w.plinth(p,79)
    # Double cheeks and bronze wear strips carry the rope sheave above the
    # landing. The three broad guides beneath the stencil feed the shuttle.
    for j in (-1,1):
        u=q+j*46*X
        w.block('Socket',u+Z*21,(49,74,42),w.ink,6)
        w.block('Collar',u+Z*41,(45,68,13),w.brass,3)
        w.block('Pillar',u+Z*152,(39,62,229),w.teal,6)
        w.block('Gilded stop',u+Z*277,(41,69,22),w.rust,5)
        w.block('Recess',u-Y*31+Z*158,(23,4,196),w.ink,2)
        w.block('Wear strip',u-Y*34+Z*158,(10,4,196),w.brass,1)
        for z in (21,68,129,252,277):
            w.stud(u-Y*(37 if z==21 else 36)+Z*z,5)
    w.block('Hanger',q+Z*247,(120,52,55),w.ink,8)
    w.block('Crown',q+Z*288,(111,46,16),w.bright,4)
    for j in (-1,0,1):
        a=q+j*22*X+57*Z
        w.barrel('Spindle',a,12,119,w.rust,Z,14,1.4)
        for i in range(10):
            w.barrel('Thread course',a+(i-4.5)*9*Z,12.6,7.4,
                     w.window if j==0 else w.paper,Z,12,1.3)
    ch=q+Z*268
    w.barrel('Outboard axle',ch,18,128,w.zinc,Y,12,3)
    w.cog(ch-Y*45,49)
    hub=w.porthole(ch-Y*56,35,w.ink)
    for i in range(6):
        v=X*cos(tau*i/6)+Z*sin(tau*i/6)
        w.beam('Sheave spoke',hub,hub+v*27,8,7,w.brass,1)
    w.dial(hub-4*Y,13,w.bright,5)
    w.dial(hub-8*Y,8,w.rust,6,6)
    w.plaque(q+Z*176-Y*48,141,42,side.upper())
    plate=q+Z*123-Y*47
    w.plaque(plate,122,39,paint=w.coal)
    w.etch(plate-Y*10,'CLOSED',14,w.paper)
    lamp=p+k*67*X-25*Y+Z*243
    w.pipe('Side arm',lamp-Z*28,lamp-Z*28-k*27*X,5,w.brass)
    w.cage(lamp,13)
    # The mask is opaque. A read lifts a jewel and shows a new legend.
    switch(w,side)
    r=plate-Y*13
    w.block('Reading shutter',r,(103,4,34),w.leaf,2)
    w.etch(r+X*11-Y*3,'READ',16,w.chalk)
    for start,end in ((-43,-36),(-36,-24)):
        a=r+start*X-Y*3+Z*(0 if start==-43 else -8)
        b=r+end*X-Y*3+Z*(-8 if end==-36 else 9)
        w.beam('Check',a,b,4,3,w.mint)
    return p


def tagbridge(w):
    # The two towers sit on the rim. A suspended way rises out over the
    # gorge and a separate reading carriage hangs on the near pair of rails.
    w.section('31 · Two lengths of suspension rope and bronze ferrules')
    a=V((344,153,112))
    b=a+488*X
    for back in (0,80):
        h=a+back*Y
        k=b+back*Y
        w.girder(h,k,39,14,w.ink)
        w.pipe('Beam',h+29*Z,k+29*Z,4,w.bright)
        v=h+Z*208-Y*63
        for u in (v,v+488*X):
            w.block('Saddle',u-Z*14,(43,31,25),w.ink,4)
            w.barrel('Cable keeper',u,14,44,w.brass,Y,16,2)
            w.stud(u-23*Y,7)
            w.beam('Neck',u-23*Z,V((u.x,75,274)),22,20,w.rust,2)
        w.line(v,v+488*X,99,6,w.rust)
        w.line(v+4*Z-4*Y,v+488*X+4*Z-4*Y,99,2.5,w.bright)
        for j in range(1,10):
            p=h+j*48.8*X+Z*29
            q=v+j*48.8*X-Z*99*(1-(j/5-1)**2)
            w.pipe('Suspender',p,q,2.5,w.brass)
            for t in (q,p):
                w.barrel('Set collar',t,6,11,w.ink,bevel=1.5)
                w.barrel('Jam nut',t,6.5,4,w.bright,bevel=.5)
    for k in (-1,1):
        p=V((588+k*244,95,320))
        q=p+k*345*X+Y*168-147*Z
        w.line(p,q,26,7,w.ink)
        w.line(p-4*Y+Z*8,q-4*Y+Z*8,26,3,w.bright)
        start=p-264*Z
        end=q-147*Z
        w.girder(start,end,32,9,w.iron)
        w.pipe('Gold cap',start+17*Z,end+17*Z,3,w.brass)
        for j in range(1,5):
            u=p.lerp(q,j/5)-Z*26*(1-(j*.4-1)**2)
            stop=start.lerp(end,j/5)+Z*17
            w.pipe('Suspension',u,stop,2.5,w.ink)
            w.barrel('Shoe',stop,6,12,w.brass,bevel=1)
            w.barrel('Clasp',u,6,11,w.rust,bevel=1)
        lantern(w,588+k*412,157,146,13)
    for i in range(22):
        w.block('Bridge sleeper',a+(i+.5)*488/22*X+Y*40+23*Z,(21,88,7),w.bark,1.2)
    # Edge arch and a vane-shaped carriage on four rollers.
    for z in (0,-14):
        w.line(a+Z*(z-28),b+Z*(z-28),42,4,w.iron)
    w.section('32 · Suspended reading carriage')
    q=w.face(588,216,93)
    for k in (-1,1):
        p=q+k*91*X
        w.block('Arm',p+20*Y,(16,65,114),w.rust,3)
        w.beam('Axle strut',p+21*Y+Z*38,p+Y*94+Z*59,14,12,w.brass,2)
        for j in (-1,1):
            h=p+53*j*Z
            w.dial(h,16,w.ink,10)
            w.dial(h-Y*7,12,w.bright,7)
            w.stud(h-Y*12,6)
        w.block('Side guard',q+X*k*108,(20,30,90),w.teal,4)
        for i in range(4):
            h=q+X*k*(119+i*6)
            w.block('Shuttle point',h,(9,22-i*4,74-i*18),
                    w.bright if i==0 else w.rust,2.5)
    w.plaque(q,203,89,paint=w.night)
    w.etch(q+Z*25-Y*10,'SPAN',17,w.paper)
    for k in (-1,1):
        w.beam('Gilt rule',q+k*46*X+25*Z-Y*11,q+k*86*X+25*Z-Y*11,2,2,w.brass)
    r=q-Y*11-Z*13
    for key,words in [('idle','READY'),('empty','NO COPY'),('plain','UNTAGGED'),('ten','10'),('twenty','20')]:
        switch(w,key,key=='idle')
        if key in ('ten','twenty'):
            w.etch(r-48*X,'TAG',18,w.paper)
            badge(w,r+33*X,int(words),23)
        else:
            w.etch(r,words,18 if key=='plain' else 21,w.chalk)
    west=stanchion(w,344,'west',-1)
    east=stanchion(w,832,'east',1)
    resident(w,w.ground(156,381),True)
    seat(w,67,[west+Z*95,west+173*Z,east+166*Z,q+Z*34,west+87*Z,q,
               east+127*Z,east+57*Z,east+290*Z,(1034,114,3),a+X*114,
               (781,79,82),(492,136,94),(282,58,78)])
