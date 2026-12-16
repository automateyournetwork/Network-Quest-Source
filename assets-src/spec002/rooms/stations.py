# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Last stops on the Iron City line. Run through workshops.py with C10, C11 or C12.

A unit here is a sixtieth of a metre. The fronts of the instruments are
vertical at their fixed depths. The lens shares the 29 degree room pitch.
A shutter is a separate removable object group, never a source of facts.
"""
from math import cos, pi, sin, tau
from mathutils import Vector as V
from waterside import X, Y, Z, ball, bend, cap, footing, lantern, seat, switch
from heights import flourish

exits = {
    'C10': [('C09',475), ('C11',734)],
    'C11': [('C09',330), ('C10',599), ('C12',845)],
    'C12': [('C11',600)],
}


def plan(w):
    if w.code == 'C10':
        return ((405,600,795), [(917,434,-1),(761,454,-1),(482,455,1),(1088,450,1)],
                {'CH22':w.ground(180,368),'CH23':w.ground(1042,351)},
                (w.face(600,253,90),12.6))
    if w.code == 'C11':
        return ((216,588,990), [(798,416,-1),(366,449,1),(810,440,-1),(1127,444,-1)],
                {'CH04':w.ground(990,348),'CH24':w.ground(85,361)},
                (w.face(588,242,82),6.8))
    return ((177,516,1008), [(752,425,-1),(661,450,-1),(322,448,1),(803,456,1)],
            {'CH25':w.ground(177,364)}, (w.face(516,291,75),8.83))


def staff(w, p, h, skin, coat, boot, trouser):
    """Sectioned boots and a coat, for the detachable resident studies."""
    footing(w,'sole-'+str(int(p.x)),p,46,23)
    for k in (-1,1):
        ankle = p+14*k*X
        w.block('Boot sole',ankle-3*Y+2*Z,(19,30,4),w.coal,1.25)
        ball(w,'Round toe',ankle-4*Y+8*Z,(9,15,5.9),boot,5,10)
        w.lathe('Boot cuff',ankle,[(9,5),(8,15),(10,21),(10,24)],boot,10)
        w.barrel('Buckle strap',ankle+18*Z,9.5,3,w.bright,n=10)
        w.pipe('Knee',ankle+20*Z,ankle+45*Z,7.4,trouser,n=10,taper=10)
    w.lathe('Coat',p,[(25,32),(24,37),(22,48),(27,h-8),(24,h-3),(14,h)],coat,16)
    w.barrel('Sam Browne',p+43*Z,24,5,boot,n=16)
    w.block('Belt plate',p-24*Y+43*Z,(10,4,7),w.bright,1)
    for d in (0,9,18):
        w.stud(p-(26-d*.14)*Y+(h-8-d)*Z,2.2,-Y,w.bright)
    w.barrel('Starched collar',p+h*Z,16,11,skin,n=12)


def eye(w, p, radius, rim):
    """The iris faces the player, the reflected dot faces the key light."""
    for r,d,m in [(1,0,rim),(.81,.13,w.ivory),(.58,.25,w.night),(.39,.32,w.black)]:
        w.barrel('Iris',p+d*radius*w.VIEW,r*radius,radius*.28,m,w.VIEW,14,.52)
    w.stud(p+radius*(.52*w.VIEW+.22*w.UP-.14*X),radius*.18,w.VIEW,w.chalk)


def handrail(w, depth):
    w.section('22 · Return rail')
    for x in range(40,1190,80):
        p=V((x,depth,0))
        w.lathe('Guard post',p,[(8,0),(8,6),(4,10),(4,40),(7,45),(6,50)],w.ink,8)
        w.barrel('Post collar',p+42*Z,6,4,w.bright,n=8)
        if x<1115:
            w.beam('Diagonal',p+8*Z,p+78*X+38*Z,3,3,w.iron)
    for h,r,m in [(11,3,w.iron),(41,5,w.ink),(46,2,w.brass)]:
        w.pipe('Handrail',V((0,depth,h)),V((1200,depth,h)),r,m,8)


def portal(w, offset, paint):
    """Upper truss and two independent lamp standards frame the apron."""
    w.section('23 · Station iron')
    for side in (-1,1):
        p=V((600+side*570,offset,0))
        w.support(p,468,paint)
        for z in (64,229,359):
            w.barrel('Collar',p+z*Z,18,9,w.rust,n=16,bevel=1.6)
            w.stud(p+z*Z-18*Y,3)
        q = w.face(p.x-side*53,147,offset)
        w.beam('Lamp arm',q+39*Z,q+39*Z+side*57*X,8,8,w.brass,1.8)
        w.beam('Lamp spur',q+39*Z+side*5*X,q+66*Z+side*53*X,4,4,w.iron)
        w.pipe('Suspension',q+39*Z,q+25*Z,2.1,w.ink)
        w.cage(q,15)
    a=w.face(12,48,offset+91)
    w.girder(a,a+1176*X,35,26,w.ink)
    for i,mat in enumerate((w.brass,w.ink,w.rust)):
        t=w.face(-30,16-22*i,offset+282)
        w.line(t,t+1260*X,53+7*i,2.3+i,mat)


def letter(w, p, width=44, seal=True):
    a=width*.5
    w.block('Letter',p,(width,4,width*.63),w.paper,1.1)
    for k in (-1,1):
        w.beam('Fold',p-Y*2,p+a*(k*X+.59*Z)-Y*2,1.5,1.5,w.rust)
        w.beam('Crease',p+X*k*a*.28-2*Y,p+a*(k*X-.59*Z)-2*Y,1.4,1.6,w.brass)
    if seal:
        w.dial(p-4*Y,a*.28,w.red,3.5,12)
        w.stud(p-6*Y,a*.125,-Y,w.bright)


def arm(w, a, b, c, coat):
    w.pipe('Sleeve',a,b,9,coat,n=10,taper=7)
    ball(w,'Elbow',b,(7.4,7.4,7.4),coat,5,10)
    w.pipe('Forearm',b,c,7,coat,n=10,taper=9.2)
    w.pipe('Gold braid',b.lerp(c,.72),b.lerp(c,.89),9.6,w.bright,n=10)


def crew(w):
    """A tide crab in his harbour cap beside a hard-hat glass diver."""
    p=w.ground(180,368)
    w.section('C10_resident_CH22')
    footing(w,'CH22',p,49,23)
    for k in (-1,1):
        for i in range(3):
            knee=p+V((k*(48+i*5),i*8-5,20+5*i))
            w.pipe('Crab thigh',p+27*Z+20*k*X,knee,6,w.rust,n=8,taper=4.1)
            w.pipe('Crab foot',knee,knee+V((k*9,0,-20-5*i)),5,w.shell,n=8,taper=1.45)
    ball(w,'Oilskins',p+44*Z,(44,32,31),w.teal,9,20)
    w.barrel('Sea belt',p+35*Z,37,7,w.night,n=20)
    for k in (-1,1):
        w.beam('Collar',p-33*Y+39*Z,p+V((22*k,-31,58)),7,4,w.ivory,1)
        a=p+V((31*k,-4,51))
        b=a+V((24*k,-11,-8))
        c=b+V((15*k,-8,21))
        arm(w,a,b,c,w.teal)
        ball(w,'Pincer',c+Z*7,(16,12,17),w.shell,7,13)
        for side in (-1,1):
            r=c+Z*13+side*7*X
            w.sweep('Claw',[r,r+side*6*X+12*Z,r+Z*(28 if k==side else 23)],
                    [8.5,5.5,.8],w.shell if k==side else w.scarf,8)
    w.dial(p-36*Y+40*Z,6,w.bright)
    ball(w,'Carapace',p+71*Z,(43,32,26),w.shell,8,18)
    for k in (-1,1):
        q=p+21*k*X+78*Z+27*w.VIEW
        eye(w,q,14,w.brass)
        for i in range(3):
            w.stud(q+V((k*(i+6),-5,-15-i)),1.3,w.VIEW,w.paper)
    bend(w,p+69*Z+34*w.VIEW,9,1.15*pi,1.85*pi,1.4,w.ink,X,w.UP,9)
    cap(w,p+91*Z,33,w.teal,w.brass,w.glass)
    w.section('C10_resident_CH23')
    p=w.ground(1042,351)
    staff(w,p,76,w.brass,w.iron,w.rust,w.teal)
    w.barrel('Diving collar',p+78*Z,32,11,w.brass,n=16,bevel=3)
    q=p+106*Z
    ball(w,'Diving bell',q,(33,32,35),w.rust,9,18)
    for k in (-1,1):
        arm(w,p+V((23*k,0,66)),p+V((37*k,0,48)),p+V((47*k,-18,57+14*k)),w.teal)
        ball(w,'Mitts',p+V((47*k,-18,57+14*k)),(9,9,10),w.elm,6,10)
        w.barrel('Side valve',q+32*k*X,12,13,w.brass,k*X,10,2)
        w.barrel('Exhaust',q+39*k*X,7,3,w.ink,k*X,10)
    q+=27*w.VIEW
    for r,d,m in [(27,0,w.bright),(23,3,w.brass),(21,4,w.night),(18,6,w.teal)]:
        w.barrel('Bullseye',q+w.VIEW*d,r,5,m,w.VIEW,20,1.3)
    for k in (-1,1):
        w.barrel('Visor glint',q+k*7*X+9*w.VIEW,3.4,3,w.mint,w.VIEW,10)
    for i in range(10):
        w.stud(q+25*(cos(i*tau/10)*X+sin(i*tau/10)*w.UP)+4*w.VIEW,1.7,w.VIEW,w.ink)
    w.sweep('Breather',[p+118*Z+25*X,p+V((60,5,103)),p+V((64,0,46)),p+V((61,-5,11)),p+V((42,-24,5)),p+V((20,-18,46))],3.7,w.ink)


def route_chain(w, a, b, count, drop):
    """Alternating oval links with a short catenary on each unloaded run."""
    p=[a.lerp(b,i/count)-drop*4*(i/count)*(1-i/count)*Z for i in range(count+1)]
    for i in range(count):
        along=p[i+1]-p[i]
        up=along.cross(w.VIEW).normalized()
        if i%2:
            up=(.34*up+.94*w.VIEW).normalized()
        q=p[i]+along*.5
        arc=[q+along*.73*cos(j*tau/12)+up*7.1*sin(j*tau/12) for j in range(13)]
        w.sweep('Chain link',arc,2.8,w.brass if i%2 else w.bright,6)


def boat(w):
    w.section('24 · Tide basin and long ferry')
    # The boat is moored beyond the rail. Its red and cream saloon sits
    # broadside so both paddle guards and the central bell are visible.
    w.tide = w.finish('Green tide','1d5961',.35,.28,.43)
    w.sun = w.finish('Sun strake','9cc7ae',.12,.36,.54)
    w.block('Harbour',w.face(600,302,726),(1340,2,344),w.tide)
    for i in range(173):
        r=w.rng
        x=r.randrange(21,1190)
        w.block('Water glint',w.face(x,r.randrange(192,329),706),
                (r.randrange(8,54),2,r.uniform(.35,1.6)),r.choice((w.sun,w.water,w.haze,w.teal)))
    for x in (104,1096):
        q=w.face(x,219,537)
        w.block('Signal pier',q,(196,33,18),w.iron,2)
        for dx in (-67,-28,28,67):
            w.barrel('Hollow pile',q+dx*X-61*Z,9,145,w.night,n=10)
            w.barrel('Flashing',q+dx*X+14*Z,11,7,w.rust,n=10)
        w.line(q-57*X+20*Z,q+57*X+20*Z,16,1.9,w.brass)
    keel=w.face(600,205,486)
    w.block('Keel',keel,(768,112,48),w.carmine,8)
    for h,x,m in ((-15,756,w.rust),(6,804,w.night),(18,830,w.bright),(25,847,w.ink)):
        w.block('Ferry planking',keel+h*Z,(x,118,9),m,3)
    for side in (-1,1):
        p=keel+side*349*X-65*Y+5*Z
        w.dial(p,71,w.ink,26,32)
        for i in range(16):
            t=i*tau/16
            d=cos(t)*X+sin(t)*Z
            w.beam('Paddle spoke',p-17*Y+7*d,p-17*Y+64*d,6,6,w.brass)
            w.block('Paddle',p+63*d-18*Y,(13,26,18),w.rust,1.1).rotation_euler.y=-t
        w.dial(p-24*Y,19,w.bright)
        w.dial(p-29*Y,10,w.iron)
        for rad,thick,col in [(71,11,w.carmine),(77,2.4,w.bright),(63,2,w.ivory)]:
            w.arch(p-31*Y,rad,col,thick,.01,pi-.01,24)
        w.beam('Ferry rail',p+50*side*X+44*Z,p+83*side*X+44*Z,3,4,w.iron)
    w.block('Saloon',keel+57*Z,(534,95,56),w.night,5)
    for i in range(-8,9):
        p=keel+31*i*X-49*Y+57*Z
        w.block('Cabin trim',p,(24,3,36),w.brass,1.3)
        w.block('Saloon light',p-2*Y,(21,1,31),w.glass if i%3 else w.window)
        w.beam('Mullion',p-3*Y-16*Z,p-3*Y+16*Z,2,2,w.ink)
    w.block('Copper roof',keel+87*Z,(570,114,13),w.carmine,4)
    w.block('Rain fin',keel+84*Z,(574,118,4),w.bright)
    for side in (-1,1):
        p=keel+side*210*X+90*Z
        w.lathe('Paired steam funnel',p,[(25,0),(22,15),(16,63),(23,67),(21,75)],w.ink)
        for z,r in ((17,24),(51,20),(66,24)):
            w.barrel('Chimney band',p+z*Z,r,6,w.brass,n=16)
    w.block('Pilothouse',keel+115*Z,(174,89,44),w.iron,4)
    for i in range(-3,4):
        w.block('Pilot window',keel+21*i*X+116*Z-45*Y,(17,2,31),w.water)
    w.block('Pilot canopy',keel+140*Z,(199,94,9),w.brass,2)
    # A copper bell hung below the turn of the bow.
    tip=w.face(600,99,278)
    w.lathe('Shift bell',tip,[(27,-15),(29,-10),(23,-6),(16,14),(12,22),(5,25)],w.brass,18)
    w.barrel('Bell lip',tip-14*Z,29,4,w.bright,n=18)
    ball(w,'Clapper',tip-19*Z,(6,6,9),w.ink,6,10)
    w.pipe('Bell rope',tip+25*Z,tip+145*Z,3,w.rust)
    for side in (-1,1):
        x=600+side*303
        mast=V((x,230,0))
        w.support(mast,353,w.iron)
        q=mast+207*Z-21*Y
        w.dial(q,25,w.brass,12)
        w.dial(q-7*Y,18,w.ink)
        w.dial(q-11*Y,9,w.bright)
        w.beam('Queen post',mast+230*Z,q-side*97*X+93*Z,12,15,w.ink,2)
        route_chain(w,q-9*Y, w.face(600+side*195,208,140),8,10)
        route_chain(w,q-9*Y, w.face(600+side*548,238,151),15,27)
        fairlead=w.face(600+side*548,238,160)
        w.beam('Hauling bracket',fairlead,fairlead+28*side*X-83*Y,16,17,w.iron,2)
        w.dial(fairlead,17,w.brass,14)
        w.dial(fairlead-10*Y,11,w.night)
        w.stud(fairlead-14*Y,6,-Y,w.bright)
        footing(w,'winch-'+str(x),mast,32,29)


def pointer(w,p,angle,r,paint):
    t=pi*(angle/180)
    delta=(cos(t)*X+sin(t)*Z)
    edge=delta.cross(Y)
    w.mesh('Tapered indicator',p,[4*edge,-4*edge,delta*r,
           4*edge-3*Y,-4*edge-3*Y,delta*r-3*Y],
           [(0,1,2),(5,4,3),(0,3,4,1),(1,4,5,2),(2,5,3,0)],paint)


def capstans(w):
    w.section('31 · Two winding drums')
    w.bench(600,573,74,145,67,w.teal)
    footing(w,'capstans',V((600,128,0)),279,73)
    for i,x in enumerate((405,795)):
        p=w.face(x,232,130)
        w.block('Capstan base',V((x,138,89)),(137,120,43),w.iron,7)
        w.block('Axle housing',p+23*Y-18*Z,(133,94,139),w.teal,9)
        w.dial(p+6*Y,72,w.ink,38,36)
        for a in range(16):
            angle=a*tau/16
            radial=cos(angle)*X+sin(angle)*Z
            tooth=w.block('Chain tooth',p+72*radial,(18,34,15),w.rust if a%2 else w.brass,2)
            tooth.rotation_euler.y=-angle
            w.stud(p-18*Y+75*radial,2.2,-Y,w.bright)
        lens=w.porthole(p-16*Y,68,w.teal)
        w.dial(lens,39,w.night,8,24)
        w.etch(lens-6*Y,'M'+str(i+1),26,w.chalk)
        w.plaque(w.face(x,163,71),161,34)
        w.plaque(w.face(x,306,70),158,33)
        for k in (-1,1):
            w.pipe('Dial feed',p+64*k*X+15*Y-63*Z,p+64*k*X+15*Y+78*Z,3.5,w.brass)
        for j in range(3):
            w.barrel('Ferry insulator',p+85*(-1 if i==0 else 1)*X+Z*(48+j*6),
                     9,4,w.ivory,n=10,bevel=1)
    w.section('32 · Common register')
    p=w.face(600,217,125)
    w.block('Meter bed',V((600,172,126)),(186,92,115),w.night,10)
    lens=w.porthole(p,100,w.night,w.brass)
    w.dial(lens,72,w.paper,7,36)
    w.dial(lens-4*Y,64,w.ivory,4,32)
    hub=lens-9*Y
    for j in range(21):
        t=pi*(.1+.8*j/20)
        d=cos(t)*X+sin(t)*Z
        w.beam('Gauge tick',hub+56*d,hub+d*(44 if not j%5 else 48),3 if not j%5 else 1.6,2,w.ink)
    w.etch(hub-2*Y-27*Z,'PO7',16,w.night)
    w.dial(hub-9*Y,11,w.rust,6)
    w.dial(hub-14*Y,6,w.bright)
    w.plaque(w.face(600,297,58),171,32)
    w.plaque(w.face(600,338,62),172,31,'',w.ink)
    for x in (301,899):
        w.cage(w.face(x,328,84),9)
    # The side windows carry carrier and actual data membership separately.
    def line(x,row,txt,color=w.chalk):
        height=min(15.7,132/(len(txt)*.92))
        w.etch(w.face(x,row,38),txt,height,color,wide=.68,tracking=.245)
    switch(w,'covered',True)
    for x in (405,795):
        line(x,168,'CARRIER ?')
    for k,x in enumerate((405,795),1):
        for state,text,color in [('up','CARRIER UP',w.mint),('down','CARRIER DOWN',w.glass),
                                 ('carries','DATA ON',w.mint),('idle','DATA OFF',w.glass)]:
            switch(w,'m'+str(k)+'_'+state)
            line(x,168 if state in ('up','down') else 311,text,color)
    switch(w,'unread',True)
    for x in (405,795):
        line(x,311,'DATA ?')
    line(600,302,'PO7 ?')
    for key,text,angle,color in [('stopped','DOWN 0 Mb/s',162,w.glass),('single','UP 100 Mb/s',90,w.mint),
                                ('double','UP 200 Mb/s',18,w.mint)]:
        switch(w,key)
        pointer(w,hub-3*Y,angle,52,w.red)
        line(600,302,text,color)
    for key,value in [('pending','?'),('empty','0'),('delivered','3')]:
        switch(w,key,key=='pending')
        line(600,343,'DESK '+value+'/3',w.ivory if key=='pending' else w.mint if key=='delivered' else w.glass)


def ferry(w):
    handrail(w,241)
    portal(w,73,w.night)
    boat(w)
    capstans(w)
    crew(w)
    w.section('34 · Dock fittings')
    for side in (-1,1):
        p=V((600+side*546,-42,0))
        w.lathe('Mooring shoe',p,[(36,0),(33,13),(23,21),(18,44),(30,50),(30,57)],w.iron,14)
        for j in range(4):
            w.barrel('Coil',p+Z*(23+j*6),24,6,w.elm,n=18,bevel=2)
        w.barrel('Bollard cap',p+58*Z,28,3,w.brass,n=18)
        footing(w,'bollard'+str(side),p,40,27)
    seat(w,120,[(304,204,212),(600,142,242),(1105,107,0),(315,75,68),
                (805,177,260),(454,192,275),(881,94,68),(937,226,34),
                (926,154,0),(125,189,127),(1064,236,244),(1086,-141,0)])


def rose(w,p,r):
    """A trumpet rose. Four layers of pierced enamel around a brass return."""
    for d,rad,m in [(0,1,w.ink),(3,.96,w.rust),(6,.91,w.bright),(10,.86,w.night)]:
        w.barrel('Sounding board',p-d*Y,r*rad,6,m,-Y,32,1.75)
    for i in range(12):
        t=i*tau/12
        ray=cos(t)*X+sin(t)*Z
        side=-sin(t)*X+cos(t)*Z
        q=p-13*Y
        w.stud(p+ray*.935*r-6*Y,2.5)
        w.beam('Rose rib',q+ray*.29*r,q+ray*.86*r,2.8,5,w.brass)
        # Glass prisms angled toward the light rather than painted lines.
        ray=cos(t+pi/12)*X+sin(t+pi/12)*Z
        side=-sin(t+pi/12)*X+cos(t+pi/12)*Z
        vs=[ray*.29*r,ray*.59*r+.13*r*side,ray*.84*r,ray*.59*r-.13*r*side,
            ray*.56*r-8*Y]
        w.mesh('Glass reed',q,vs,[(0,1,4),(1,2,4),(2,3,4),(3,0,4),(0,3,2,1)],
               w.sea if i%2 else w.amber)
    w.porthole(p-21*Y,r*.31,w.glass)


def echo_hall(w):
    portal(w,72,w.iron)
    handrail(w,253)
    w.section('24 · Pipe galleries')
    for x in (216,588,990):
        p=w.face(x,118,350)
        for k in (-1,1):
            base=V((x+k*142,327,-12))
            w.support(base,367,w.night)
        for d,r,m,weight in [(0,158,w.ink,17),(-18,151,w.rust,8),(-23,145,w.bright,3)]:
            w.arch(w.face(x,191,338+d),r,m,weight,.01,pi-.01,32)
        for j in range(-6,7):
            foot=V((x+j*21,315,0))
            top=foot+Z*(191-abs(j)*10+8*(j%2))
            w.pipe('Organ flue',foot,top,9.3,w.brass if j%2 else w.iron,12)
            w.barrel('Resonator cap',top,10,7,w.bright,n=12,bevel=1.5)
            w.barrel('Ferrule',top-Z*12,10,5,w.rust,n=12,bevel=1)
            w.block('Aperture',top-9*Y-Z*20,(9,2,6),w.coal)
            w.barrel('Swell shutter',foot+113*Z,10,8,w.rust,n=12)
        rose(w,p,72 if x==588 else 56)
    for x in (362,815):
        lantern(w,x,151,240,17)
        for k in (-1,1):
            t=w.face(x+k*9,109,240)
            w.sweep('Recurved support',[t,t+18*k*X,t+29*k*X+17*Z,t+16*k*X+29*Z,
                      t+9*k*X+22*Z],3.6,w.brass,7)
    for side in (-1,1):
        p=V((600+side*565,179,0))
        for i in range(4):
            q=p+V((-side*17*i,0,222+13*i))
            w.lathe('Echo trumpet',q,[(4,0),(4,30),(9,39),(14,45)],w.brass,10)
            w.barrel('Trumpet lip',q+45*Z,15,3,w.bright,n=10)
            w.barrel('Mouth',q+47*Z,12,2,w.ink,n=10)


def official(w,post):
    p=w.ground(177,364) if post else w.ground(85,361)
    w.section('C12_resident_CH25' if post else 'C11_resident_CH24')
    coat=w.teal if post else w.night
    staff(w,p,85,w.skin,coat,w.elm,w.graphite)
    head=p+Z*109-3*Y
    if post:
        hair=w.finish('Pewter curls','dad3bd',.12,.62)
        ball(w,'Silver bun',head+V((-26,9,10)),(17,19,19),hair,7,14)
        for k in (-1,1):
            q=head+20*k*X+8*w.VIEW
            for i in range(3):
                ball(w,'Silver wave',q-i*8*w.UP+i*k*2*X,(6+i,8,10),hair,6,10)
            w.stud(q+5*k*X-13*w.UP+7*w.VIEW,3,w.VIEW,w.bright)
    ball(w,'Cheeks',head,(24,22,25),w.skin,8,16)
    for k in (-1,1):
        ball(w,'Ear',head+k*23*X,(4,4,7),w.skin,5,9)
        hair=w.silver if post else w.elm
        for j in range(3):
            q=head+V(((19+j*2)*k,5+j*4,9-j*6))
            ball(w,'Curl',q,(6,9,13),hair,5,9)
        q=head+18*w.VIEW+k*9*X
        eye(w,q,7.4,w.brass)
        w.sweep('Brow',[q+8*w.UP-k*4*X,q+11*w.UP,q+10*w.UP+6*k*X],1.35,hair,5)
        w.beam('Lapels',p-25*Y+63*Z,p+V((18*k,-17,86)),6,3,w.bright,1)
        end=p+V((33*k,-19,58 if post or k==-1 else 79))
        arm(w,p+V((21*k,0,76)),p+V((36*k,-4,60)),end,coat)
        ball(w,'Gloves',end,(7,7,8),w.paper,5,10)
    ball(w,'Nose',head+V((1,-22,6)),(4.5,7,5),w.skin,5,10)
    bend(w,head+23*w.VIEW-3*w.UP,8,1.21*pi,1.8*pi,1.1,w.rust,X,w.UP,7)
    if post:
        for k in (-1,1):
            q=head+26*w.VIEW+k*10*X
            bend(w,q,9.4,0,tau,1.45,w.bright,X,w.UP,16)
            w.pipe('Temple',q+k*9*X,q+k*13*X-21*w.VIEW,1.6,w.brass,n=6)
            w.beam('Fold',q+k*6*X-9*w.UP,q+k*9*X-7*w.UP,1,1,w.rust)
        cap(w,head+Z*20,26,w.teal,w.brass,w.globe)
        letter(w,p+V((33,-28,70)),42)
        w.beam('Mail bag strap',p+V((20,-16,80)),p+V((-23,-22,40)),6,4,w.elm,1)
        q=p+V((-24,-15,42))
        w.block('Courier satchel',q,(26,18,22),w.rust,4)
        w.block('Satchel flap',q-6*Y+6*Z,(27,12,10),w.elm,3)
        w.stud(q-13*Y,4,-Y,w.bright)
    else:
        crown=head+Z*17
        w.lathe('Bowler',crown,[(25,0),(26,11),(21,21),(14,24),(2,25)],w.night,18,w.UP)
        w.barrel('Hat brim',crown,34,4,w.iron,w.UP,20,1.2)
        w.barrel('Ribbon',crown+7*w.UP,26.4,6,w.brass,w.UP,20)
        q=p+V((39,-25,101))
        w.pipe('Monocle handle',q-40*Z-9*X,q,3.4,w.brass,n=8)
        w.porthole(q,15.7,w.sea)
        w.beam('Reflection',q-6*Y+Z*6,q-6*Y+4*X-2*Z,2.2,1.3,w.ivory)
        w.dial(p-27*Y+60*Z,5,w.mint)


def docket(w):
    w.section('31 · Docket reader')
    w.bench(216,149,92,117,66,w.elm)
    footing(w,'docket',V((216,143,0)),82,52)
    p=w.face(216,227,135)
    w.block('Press body',p+48*Y-4*Z,(89,62,160),w.iron,10)
    for k in (-1,1):
        t=V((216+58*k,150,68))
        w.lathe('Press guide',t,[(11,0),(9,8),(6,21),(6,167),(10,176),(11,191)],w.brass,10)
        for z in (22,111,164):
            w.barrel('Splined guide',t+z*Z,10,5,w.ink,n=10,bevel=1)
    w.block('Reader yoke',V((216,145,246)),(150,52,19),w.night,5)
    w.block('Architrave',V((216,145,258)),(164,58,7),w.brass,2)
    w.plaque(w.face(216,146,81),140,30,'DOCKET')
    q=w.porthole(p,61,w.teal)
    w.dial(q,38,w.amber,7)
    for i in range(2):
        w.beam('Reflection',q-5*Y+V((-23+i*13,0,1)),q-5*Y+V((-11+i*13,0,20)),3,3,w.chalk)
    for k in (-1,1):
        leaf=V((216+k*26,118,73))
        w.block('Fold',leaf,(51,66,9),w.paper,1.6).rotation_euler.y=k*.12
        for line in range(4):
            w.block('Ink',leaf-16*Y+9*line*Y+5*Z,(29+4*(line%2),1.6,1.2),w.rust).rotation_euler.y=k*.12
    w.pipe('Book spine',V((216,85,78)),V((216,155,78)),4,w.elm)
    w.plaque(w.face(216,348,76),156,32)
    for tag,word in [('idle','WAITING'),('hearing','BOUND'),('crown','CROWN'),('branch','BRANCH'),('isolated','ISOLATED')]:
        switch(w,tag,tag=='idle')
        w.etch(w.face(216,353,59),word,15,w.glass if tag in ('idle','isolated') else w.mint)
        if tag != 'idle':
            w.barrel('Wax',V((245,108,82)),12,3,w.red,n=10,bevel=.75)
            w.barrel('Seal mark',V((245,108,84)),7,1,w.bright,n=6)


def trolley(w, works):
    # The two crews use the same allotted footprint. The unused carriage
    # stays packed away, and neither survives a verdict in the closed Hall.
    switch(w,'works' if works else 'escort')
    base=V((355,121,0))
    color=w.scarf if works else w.teal
    for k in (-1,1):
        q=base+k*12*X
        w.block('Sole',q+3*Z,(16,23,6),w.coal,1.2)
        w.pipe('Gaiter',q+5*Z,q+44*Z,6.8,w.ink,n=10,taper=8)
        w.barrel('Boot strap',q+21*Z,7,4,w.brass,n=10)
    w.lathe('Work coat',base,[(21,34),(17,42),(22,63),(14,72)],color,n=14)
    for k in (-1,1):
        q=base+k*22*X+V((0,-24,49))
        arm(w,base+V((17*k,0,64)),base+V((27*k,-11,54)),q,color)
        ball(w,'Gauntlet',q,(6,6,7),w.rust,5,8)
        w.beam('Bib',base+V((k*10,-11,66)),base+V((k*7,-17,37)),6,4,w.night,1)
    q=base+Z*89
    ball(w,'Face',q,(21,20,22),w.skin,7,13)
    for k in (-1,1):
        eye(w,q+9*k*X+18*w.VIEW,7,w.brass)
        ball(w,'Ear',q+20*k*X,(4,5,6),w.skin,4,8)
        w.beam('Bib strap',base+V((k*13,-19,66)),base+V((k*10,-22,35)),5,3,w.teal if works else w.night)
        w.stud(base+V((k*10,-25,48)),2,-Y,w.bright)
        w.block('Gaiter clasp',base+k*12*X+V((0,-8,22)),(7,3,4),w.bright)
    w.barrel('Bib belt',base+36*Z,21,6,w.ink,n=14)
    w.block('Belt buckle',base-23*Y+36*Z,(10,4,6),w.bright)
    ball(w,'Nose',q+21*w.VIEW-4*w.UP,(3,3.6,3),w.skin,4,8)
    w.sweep('Smile',[q+(20-abs(j)*.4)*w.VIEW+(j*j-11)*w.UP+j*3.4*X for j in range(-2,3)],1.05,w.elm,5)
    if works:
        w.lathe('Hard hat',q+w.UP*15,[(25,-1),(24,6),(17,14),(9,16),(2,17)],w.brass,16,w.UP)
        w.barrel('Peak',q+w.UP*15,28,4,w.bright,w.UP,n=16)
        w.barrel('Headlamp',q+22*w.UP+24*w.VIEW,5,4,w.globe,w.VIEW,n=10)
        t=base-48*Y+Z*14
        for k in (-1,1):
            w.dial(t+k*36*X-15*Y,12,w.ink,8)
            w.dial(t+k*36*X-22*Y,6,w.brass)
        w.block('Wheelbarrow',t+Z*8,(115,29,8),w.iron,2)
        for i in range(2):
            w.beam('Spare span',t-53*X+Z*(13+i*16),t+53*X+Z*(13+i*16),6,6,w.brass)
        for i in range(5):
            q=t+V((-50+20*i,0,20))
            w.beam('Cross brace',q+7*Z*(-1)**i,q+20*X-7*Z*(-1)**i,4,4,w.rust)
    else:
        cap(w,q+13*Z,24,w.teal,w.brass,w.ivory)
        flourish(w,q+20*Z-13*X,V((-21,-6,36)),6,w.ivory)
        letter(w,base+V((0,-28,49)),43)


def messenger(w):
    w.section('32 · Messenger cabinet')
    w.bench(588,303,66,141,57,w.teal)
    footing(w,'messenger',V((588,124,0)),142,62)
    p=w.face(588,238,121)
    w.block('Cabinet shell',p+31*Y,(294,92,224),w.night,16)
    w.block('Lining',p-13*Y,(286,12,214),w.brass,5)
    w.block('Enamel',p-21*Y,(277,11,208),w.ink,4)
    for side in (-1,1):
        x=588+side*145
        post=V((x,103,58))
        w.lathe('Jack pins',post,[(10,0),(8,9),(6,61),(8,110),(7,126),(6,173),(11,182),(9,196)],w.brass,10)
        for z in (16,63,123,159,184):
            w.barrel('Jack inserts',post+z*Z,11,6,w.iron,n=10,bevel=1)
        w.cage(post+Z*209,9)
        for dz in (-75,74):
            w.stud(p+side*129*X+dz*Z-26*Y,5)
    w.plaque(w.face(588,146,87),222,33,'MESSENGER')
    for x in (521,655):
        w.porthole(w.face(x,222,89),62,w.night)
        w.plaque(w.face(x,279,68),98,24)
    w.plaque(w.face(588,318,64),242,31)
    w.plaque(w.face(588,356,48),266,29)

    def port(x,vid):
        q=w.face(x,232,54)
        w.dial(q,44,w.teal if vid=='10' else w.rust,5,28)
        w.etch(q-4*Y+6*Z,vid,25,w.chalk)
        w.etch(q-4*Y-18*Z,'VLAN',10,w.paper)
    switch(w,'active')
    port(655,'10')
    w.etch(w.face(655,284,51),'A3',16,w.chalk)
    w.etch(w.face(531,323,48),'C5 20',14,w.paper)
    w.stud(w.face(577,323,48),4,-Y,w.brass)
    # The unoccupied jack changes when the messenger moves to the spare.
    bend(w,w.face(607,323,48),4,0,tau,1.5,w.brass,X,Z,10)
    switch(w,'covered',True)
    for x in (521,655):
        q=w.face(x,232,51)
        w.dial(q,45,w.iron,6)
        for j in range(-2,3):
            w.beam('Blind',q+V((-29,-5,j*13)),q+V((29,-5,j*13)),4,4,w.night)
        w.etch(w.face(x,284,50),'---',12,w.brass)
    w.etch(w.face(588,323,48),'NO ACTIVE TEST',14,w.ivory)
    w.etch(w.face(588,361,30),'SEALED',14,w.glass)
    for tag,text,vid in [('original','C3','20'),('reassigned','C3','10'),('spare','C4','10')]:
        switch(w,tag)
        port(521,vid)
        w.etch(w.face(521,284,51),text,16,w.chalk)
        w.etch(w.face(651,323,48),'C3 20' if tag=='spare' else 'C4 10',14,w.paper)
    for tag,label in [('fitted','A2-C1 FITTED'),('out','A2-C1 OUT')]:
        switch(w,tag)
        w.etch(w.face(534,361,30),label,12,w.mint if tag=='fitted' else w.glass,wide=.67,tracking=.21)
    for tag,label in [('pending','REPLY ?'),('silent','NO REPLY'),('confirmed','REPLY YES')]:
        switch(w,tag)
        w.etch(w.face(661,361,30),label,12,w.mint if tag=='confirmed' else w.glass if tag=='silent' else w.paper,wide=.67,tracking=.21)
    w.section('33 · Mirror gallery')
    p=V((990,243,0))
    for k in (-1,1):
        w.support(p+k*140*X,236,w.night)
        w.cage(p+k*141*X+244*Z,12)
    switch(w,'vacant',True)
    # The witness appears only while the clerk has an open hearing.
    p=V((990,194,0))
    w.lathe('Speaking tube foot',p,[(52,0),(51,7),(32,12),(29,24),(22,30),(11,43),
            (11,89),(24,96),(26,106)],w.iron,18)
    for h,r in [(8,49),(31,22),(88,15),(105,26)]:
        w.barrel('Tube collar',p+h*Z,r,6,w.brass,n=18,bevel=2)
    q=p+127*Z
    w.lathe('Trumpet',q,[(18,-12),(27,8),(33,15),(50,27),(58,30)],w.brass,24,w.VIEW)
    for i,(r,m) in enumerate([(56,w.bright),(53,w.rust),(44,w.elm),(32,w.ink),(15,w.black)]):
        w.barrel('Horn',q+(31+2*i)*w.VIEW,r,3,m,w.VIEW,24,.8)
    for i in range(-2,3):
        w.pipe('Grille',q+41*w.VIEW+5*i*X-11*w.UP,q+41*w.VIEW+5*i*X+11*w.UP,1,w.zinc,n=5)
    w.plaque(w.face(990,322,92),147,29,'CALL')
    w.section('34 · Tribunal seal')
    for side in (-1,1):
        p=V((600+side*563,-83,0))
        w.plinth(p,29)
        w.cage(p+44*Z,13)


def hall(w):
    echo_hall(w)
    docket(w)
    messenger(w)
    official(w,False)
    trolley(w,True)
    trolley(w,False)
    seat(w,132,[(990,223,256),(202,102,68),(820,198,42),(466,80,59),
                (593,74,32),(103,202,113),(170,176,204),(277,113,70),
                (789,154,153),(368,168,223),(945,64,0)])


def pine(w,x,row,depth,h,shade):
    p=w.face(x,row,depth)
    w.pipe('Pine trunk',p,p+h*Z,.034*h,w.elm,n=5,taper=1.6)
    for i in range(4):
        q=p+Z*h*(.19+.17*i)
        r=(.195-.029*i)*h
        vs=[V((cos(tau*k/10)*r,sin(tau*k/10)*r,(k%2)*r*.37)) for k in range(10)]
        vs+=[V((0,0,h*.38))]
        w.mesh('Fir canopy',q,vs,[(j,(j+1)%10,10) for j in range(10)],shade)


def beyond(w):
    """An actual valley behind the last gate. Warm aerial strata get
    progressively cooler up to the pines on the near slope."""
    w.section('25 · The distant question')
    colors=[w.finish('Dusk '+str(i),rgb,.02,1,.85) for i,rgb in
            enumerate(('bd634c','df7847','f39656','ffad63','ffbf70','ffd68e','ffe9a9'))]
    # Vanishing road, ridge caps and sun use their own intervening depth.
    for i,color in enumerate(colors):
        w.block('Twilight',w.face(600,58+28*i,710),(1360,4,35),color)
    w.block('Last embers',w.face(600,-19,710),(1360,4,153),colors[0])
    sun=w.face(618,161,655)
    w.barrel('Sun disc',sun,44,3,w.globe,w.VIEW,n=40)
    for x,y,n in [(124,118,170),(228,164,120),(834,127,175),(1059,144,124),(1151,112,200),(406,147,98),(674,152,135),(482,169,86),(641,180,75),(491,121,75)]:
        q=w.face(x,y,632)
        ball(w,'Thin cloud',q,(n*.54,2.4,2.7),colors[5],4,11)
        ball(w,'Thin cloud',q+V((6,-1,2)),(n*.29,2,3),colors[4],4,10)
    shades=[w.finish('Mountain '+str(i),rgb,.02,.93,.4)
            for i,rgb in enumerate(('da805b','975561','645165','39475e','213841'))]
    snow=w.finish('High ridges','ffe3bc',.05,.84,.78)
    w.block('Far valley',w.face(600,279,630),(1360,2,133),shades[2])
    for x,y,h,r,depth,n in [
        (110,78,252,170,609,1),(280,102,262,186,552,2),
        (20,129,210,235,515,3),(127,182,130,192,512,3),
        (1058,128,188,280,606,1),(917,87,219,174,565,2),
        (1170,81,255,261,536,2),(1009,155,196,182,513,3),
        (581,188,104,105,610,0),(690,158,133,132,609,1),(482,143,168,153,598,1),
        (768,129,177,150,546,2),(358,155,151,185,544,2),(490,197,105,173,524,3),
        (736,181,111,133,520,3)]:
        peak=w.face(x,y,depth)
        left=V((-r,0,-h))
        right=V((r*.86,0,-h))
        mid=V((-r*.13,-36,-h))
        w.mesh('Sunlit peak',peak,[V(),left,mid],[(0,1,2)],shades[n])
        w.mesh('Shadow peak',peak,[V(),mid,right],[(0,1,2)],shades[n+1])
        if n<3:
            w.mesh('High pass',peak-1.2*Y,[V(),left*.31,left*.17+mid*.035,mid*.29,
                    right*.12+mid*.025,right*.35],[(0,1,2),(0,2,3),(0,3,4),(0,4,5)],snow)
    field=w.finish('Fescue','a48148',.08,.74,.41)
    w.block('Misty plain',w.face(600,280,505),(1360,3,147),field)
    # Keep the last curve visible between the brass stamp and the gate.
    way=[(544,214,1),(514,218,2),(526,222,3),(578,225,5),(614,230,6),
         (610,234,7),(536,239,9),(496,244,12),(502,250,16),(562,256,22),
         (680,273,23),(683,283,32),(664,295,44),(618,332,71)]
    for off,color in [(3.2,w.elm),(0,w.ivory)]:
        vs=[w.face(x+k*(width+off),row,471-idx*6+off) for idx,(x,row,width) in enumerate(way) for k in (-1,1)]
        w.mesh('Winding road',vs[0],[q-vs[0] for q in vs],[(i,i+2,i+3,i+1) for i in range(0,len(vs)-2,2)],color)
    for i in range(20):
        side=(-1)**i
        edge=w.rng.randrange(106,214)
        h=w.rng.randint(49,87)+.29*edge
        pine(w,550+side*edge,265+w.rng.randint(-2,35),386+i*2,h,w.leaf if i%3 else w.night)
    for i in range(11):
        side=(-1)**i
        pine(w,553+side*w.rng.randint(162,215),312,308+4*i,w.rng.randint(113,173),w.night)
    for i in range(39):
        x=17*i-25 if i<18 else (i-18)*19+849
        h=w.rng.randint(75,174) + (67 if i<5 or i>33 else 0)
        pine(w,x,302+w.rng.randint(-11,14),320+i,h,w.night if i%4 else w.leaf)
    for x,y,r in [(531,136,7),(554,124,10),(553,150,6)]:
        p=w.face(x,y,501)
        for side in (-1,1):
            w.sweep('Bird',[p,p+r*V((.5*side,0,.4)),p+r*V((side,0,.56))],[1.6,1.3,.2],w.night,5)


def rib(w,name,p,rad,width,start,end,deep,shade):
    """A voussoir with smooth radial cut and a real soffit."""
    vs=[]
    for i in range(5):
        t=start+(end-start)*i/4
        d=cos(t)*X+sin(t)*Z
        vs.extend([d*rad,d*(rad+width),d*(rad+width)+deep*Y,d*rad+deep*Y])
    faces=[(i+j,i+(j+1)%4,i+4+(j+1)%4,i+4+j) for i in range(0,16,4) for j in range(4)]
    w.mesh(name,p,vs,faces+[(3,2,1,0),(16,17,18,19)],shade,1.2)


def boundary(w):
    handrail(w,246)
    portal(w,68,w.night)
    beyond(w)
    w.section('27 · Western wicket')
    p=V((550,186,72))
    stone=w.finish('Granite with bronze dust','73675a',.19,.75)
    for k in range(15):
        a=k*pi/15
        rib(w,'Locking stone',p,219,36,a+.003,a+pi/15-.003,69,stone if k%2 else w.iron)
        t=a+pi/30
        q=p-2*Y+236*(cos(t)*X+sin(t)*Z)
        w.stud(q,5,-Y,w.brass)
        w.stud(q-5*Y,3,-Y,w.bright)
    for r,d,m,b in [(255,0,w.ink,8),(258,-7,w.brass,4),(219,-4,w.bright,5),(212,4,w.night,9),
                    (206,8,w.brass,4),(200,42,w.ink,10),(199,49,w.glass,2)]:
        w.arch(p+d*Y,r,m,b,.001,pi-.001,38)
    for side in (-1,1):
        # Heavy foundations. Luminous eyes are lanterns, never route signals.
        q=V((550+side*235,194,0))
        w.lathe('Gate tower',q,[(63,0),(64,12),(60,18),(51,22),(44,38),(42,160),
            (53,173),(47,184),(34,188)],w.iron,n=16)
        for h,r,m in [(12,65,w.rust),(24,55,w.brass),(47,46,w.night),(136,45,w.brass),
                      (161,48,w.ink),(175,53,w.bright)]:
            w.barrel('Spandrel',q+h*Z,r,7,m,n=16,bevel=2)
        w.lathe('Gate cupola',q+181*Z,[(46,0),(42,7),(36,19),(21,28),(7,37),(2,52)],w.teal,n=16)
        for j in range(5):
            v=V((cos(pi*j/4),-sin(pi*j/4),0))
            w.sweep('Roof seam',[q+183*Z+46*v,q+201*Z+36*v,q+209*Z+22*v,q+219*Z+8*v],2.1,w.brass,6)
        w.barrel('Weather vane',q+238*Z,3,36,w.brass,n=8)
        w.stud(q+257*Z,6,Z,w.glass)
        w.block('Sconce shield',q+V((0,-41,93)),(43,24,78),w.night,5)
        w.cage(q+V((0,-64,93)),17)
        w.beam('Sconce bracket',q+V((0,-64,126)),q+V((0,-32,126)),8,8,w.brass,1)
        footing(w,'postern-'+str(side),q,78,50)
    # Winged letter at the crown of the arch.
    crest=p+246*Z-39*Y
    for side in (-1,1):
        for j in range(4):
            q=crest+V((side*(18+j*7),1,18-j*9))
            flourish(w,q,V((side*(66-6*j),0,16-j*10)),9,w.teal if j%2 else w.brass,j%2)
    w.porthole(crest,37,w.teal)
    letter(w,crest-19*Y,42)
    # A permanently latched boundary, whether or not the post is operating.
    for h in (22,58):
        for m,r,d in [(w.ink,5,0),(w.brass,2,-6)]:
            w.pipe('Wicket rail',V((351,221+d,h)),V((749,221+d,h)),r,m,n=8)
    for x in range(365,750,32):
        w.barrel('Palisade',V((x,220,41)),4.3,82,w.ink,n=8)
        w.barrel('Rivet',V((x,220,76)),7,9,w.brass,n=8)
    # The extra red portcullis closes the LOCAL mail service under isolation.
    switch(w,'isolated')
    for dx in range(-160,161,40):
        h=(200**2-dx**2)**.5
        t=V((550+dx,197,0))
        w.pipe('Drop bar',t+34*Z,t+(72+h)*Z,6,w.ink,n=8)
        w.pipe('Bar edge',t+34*Z-6*Y,t+(72+h)*Z-6*Y,1.4,w.rust,n=5)
    w.plaque(w.face(554,187,134),267,43,'',w.carmine)
    w.etch(w.face(554,193,118),'LOCAL POST CLOSED',13,w.chalk)
    w.section('28 · Creeping brass')
    for side in (-1,1):
        root=V((550+side*257,160,38))
        stem=[root+V((side*d,-j*3,h)) for j,(d,h) in enumerate(
              [(0,0),(30,14),(34,57),(3,84),(19,105),(29,153),(10,189),(-8,202)])]
        w.sweep('Climbing vine',stem,[5,4.4,4,3.9,3.2,2.7,2,1],w.leaf)
        for j,q in enumerate(stem[1:]):
            k=side if j%2 else -side
            flourish(w,q,V((k*(23-j),-7,23+j)),9,w.water if j%2 else w.leaf,side==1)
            if j%2:
                for m in range(3):
                    w.stud(q+X*m*6-Y*4-Z*(4 if m%2 else 0),4.8,-Y,w.scarf)
    # A physical frame behind the player-readable boundary sign.
    p=V((1008,199,0))
    for k in (-1,1):
        q=p+k*110*X
        w.support(q,292,w.iron)
        w.barrel('Sign finial',q+308*Z,4,41,w.brass,n=10)
        w.stud(q+328*Z,9,Z,w.globe)
    for h in (62,262):
        w.block('Hanging board',p+Z*h,(251,27,24),w.iron,4)
        w.girder(p+Z*h-112*X-16*Y,p+Z*h+112*X-16*Y,18,10,w.ink)
    w.block('Panel',p+166*Z,(218,12,213),w.teal,5)
    # The written sign changes height with the signed verdict. The
    # cast-metal road sign beneath it carries no second copy of the text.
    q=w.face(1008,216,156)
    w.plaque(q,188,43,'',w.ink)
    for side in (-1,1):
        for j in range(3):
            v=q+side*(32+j*17)*X-12*Y
            for k in (-1,1):
                w.beam('Chevron',v+side*10*X+12*k*Z,v,4,4,w.brass)
    w.dial(q-14*Y,21,w.carmine,5)
    w.block('Limit bar',q-19*Y,(29,3,6),w.paper,1)
    w.plaque(w.face(1008,273,150),140,37,'',w.ink)
    footing(w,'notice',p,121,36)


def post(w):
    w.section('30 · The last post')
    w.bench(516,312,47,98,66,w.elm)
    footing(w,'desk',V((516,95,0)),149,54)
    # A bank of pigeonholes around the receipt window, with separate slots
    # for the city letter and the clerk's filed impression.
    w.block('Pigeonhole back',V((516,127,101)),(280,38,72),w.ink,5)
    for h in (67,97,130):
        w.block('Shelf',V((516,110,h)),(284,51,4),w.brass,1.1)
    for dx in (-138,-100,-63,63,100,138):
        w.block('Divider',V((516+dx,109,101)),(4,51,66),w.rust,1)
    for dx in (-120,-81,81,120):
        for dz in (83,114):
            w.block('Shadow well',V((516+dx,96,dz)),(31,10,24),w.black,1)
            w.block('Slot strake',V((516+dx,86,dz-9)),(27,12,4),w.elm,1)
    w.plaque(w.face(516,283,81),127,38)
    w.plaque(w.face(516,343,44),179,32)
    for side in (-1,1):
        q=V((516+side*148,92,69))
        w.lathe('Lamp mount',q,[(11,0),(10,7),(4,14),(4,47),(9,53)],w.ink,10)
        w.cage(q+72*Z,9)
    for name,word in [('waiting','WAIT'),('crown','E1'),('branch','E2'),('isolated','E3')]:
        # The local bars and the desk shutter are one physical action.
        if name=='isolated':
            switch(w,'sealed')
        else:
            switch(w,name,name=='waiting')
        color=w.glass if name in ('waiting','isolated') else w.mint
        w.etch(w.face(516,288,60),word,19,color)
        if name=='waiting' or name=='isolated':
            w.etch(w.face(516,348,28),'SHUT' if name=='isolated' else 'NO VERDICT',13.8,w.glass)
        q=V((516,95,136))
        if name=='crown':
            for k in range(-2,3):
                height=20+12*(k%2==0)
                v=q+X*k*12
                w.pipe('Crown prong',v,v+height*Z+X*k*2,7,w.brass,n=8,taper=2)
                w.stud(v+height*Z+X*k*2,4.2,Z,w.glass)
            w.block('Circlet',q+4*Z,(65,16,11),w.bright,3)
        if name=='branch':
            w.pipe('One good branch',q-36*X,q+34*X+19*Z,4,w.brass,n=8,taper=1.2)
            for i in range(4):
                flourish(w,q+(16*i-32)*X+i*5*Z,V((20,0,22)),7,w.water)
        if name=='isolated':
            w.dial(q+11*Z,19,w.red,9)
            w.block('Closure bar',q+11*Z-6*Y,(24,4,5),w.ivory,1)
    switch(w,'letter')
    letter(w,V((396,75,113)),29)
    w.etch(w.face(516,348,28),'SEND LETTER',12.6,w.paper)
    switch(w,'unfiled')
    letter(w,V((636,75,113)),29)
    switch(w,'received')
    w.etch(w.face(516,348,28),'ALDER ONLY',13.8,w.mint)
    switch(w,'filed')
    letter(w,V((636,75,83)),29)
    w.plaque(w.face(636,343,42),69,29,'FILED',w.teal)
    w.section('31 · The seal handle')
    p=V((427,108,133))
    w.barrel('Pad',p+3*Z,21,7,w.elm,n=18,bevel=1)
    w.lathe('Stamp handle',p,[(16,7),(17,13),(12,17),(6,25),(11,33),(8,38)],w.brass,14)
    ball(w,'Stamp knob',p+39*Z,(18,16,10),w.red,7,15)
    p=V((584,97,132))
    w.lathe('Quill pot',p,[(10,0),(13,12),(7,16),(8,23)],w.night,12)
    w.barrel('Rim',p+22*Z,10,3,w.brass,n=12)
    flourish(w,p+22*Z,V((20,-3,35)),6,w.paper)


def postern(w):
    boundary(w)
    post(w)
    official(w,True)
    w.section('35 · Return stair')
    for side in (-1,1):
        p=V((600+side*540,-17,0))
        w.plinth(p,30)
        w.barrel('Safety lamp',p+35*Z,8,31,w.brass)
        w.cage(p+68*Z,14)
    seat(w,143,[(396,85,113),(427,108,133),(548,357,195),(516,88,107),
                (699,194,94),(584,97,132),(257,140,108),(981,122,0)])


def furnish(w):
    # Omit zero-length strokes before extruding the station inscriptions.
    w.glyphs['2']='0110304142230444'
    w.glyphs['3']='00304132433404 1232'
    w.glyphs['b']='00043443321202'
    w.glyphs['s']='41110233433404'
    w.glyphs['/']='0440'
    w.glyphs['?']='0110304122 2324'
    w.amber=w.finish('Amber opal','ffb645',.15,.18,.74)
    w.sea=w.finish('Aquamarine','2ec9ba',.16,.22,.68)
    w.skin=w.finish('Copper cheeks','ce814f',.09,.51,.1)
    w.silver=w.finish('Silver hair','ccb894',.11,.6,.1)
    w.shell=w.finish('Carapace','c53718',.14,.47,.18)
    {'C10':ferry,'C11':hall,'C12':postern}[w.code](w)
