# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Court and Aviary, built separately by workshops.py -- C07 or C08.

All positions are in the same 60 drawing units per metre as C09. Every
reading is an independent mechanical fitting. The room never elects a root
or issues a receipt. T111, T113, T114 and T117 have separate fitting marks.
"""
from math import pi, tau, sin, cos
from mathutils import Vector as V
from waterside import X, Y, Z, ball, bend, cap, footing, lantern, seat, switch


def plan(w):
    if w.code == 'C07':
        return ((210,600,990), [(948,428,-1),(845,447,-1),(354,445,1),(1070,429,1)],
                {'CH01':w.ground(180,370),'CH18':w.ground(1074,365),
                 'CH19':w.ground(291,375)}, (w.face(600,268,90),12.18))
    return ((326,600,874), [(995,459,-1),(824,451,-1),(373,450,1),(1090,464,1)],
            {'CH20':w.face(1006,135,138),'CH21':w.ground(177,373)},
            (w.face(600,273,58),7.25))


def flourish(w, p, stem, breadth, shade, reverse=False):
    """A folded leaf or pinion with an embossed midrib and separate edge."""
    edge = stem.cross(w.VIEW).normalized()*breadth
    middle = stem*.44
    peak = middle+w.VIEW*breadth*.67
    shape = [V(),middle*.55-edge*.82,middle*1.5-edge*.78,stem,
             middle*1.5+edge*.78,middle*.55+edge*.82]
    # Convex faces on both sides. A point is always free of its neighbour.
    vs = shape+[peak,middle-w.VIEW*breadth*.62]
    fs = [((i+1)%6,i,6) for i in range(6)]+[(i,(i+1)%6,7) for i in range(6)]
    w.mesh('Leaf blade',p,vs,fs,shade)
    w.sweep('Forged vein',[p,p+peak,p+stem],[1.8,1.45,.35],w.bright,5)
    side = [0,5,4,3] if reverse else [0,1,2,3]
    w.sweep('Rain fin',[p+shape[i] for i in side],.86,w.brass,5)


def clock(w):
    """Public clock above the hearings. Its hands stay still on this plate."""
    p=w.face(600,30,148)
    w.dial(p+6*Y,51,w.coal,17,48)
    q=w.porthole(p,49,w.night,w.rust)
    for i in range(48):
        t=tau*i/48
        v=cos(t)*X+sin(t)*Z
        major=i%4==0
        w.pipe('Index',q+(28 if major else 32)*v,q+36*v,
               1.9 if major else .87,w.chalk if major else w.bright,6)
    for v in (-X*21+14*Z,X*27+18*Z):
        w.pipe('Hand',q-2*Y-v*.21,q-2*Y+v,3.2,w.glass,7,.85)
    w.dial(q-4*Y,6,w.bright,4)
    w.stud(q-7*Y,3,mat=w.red)
    for k in (-1,1):
        for i in range(3):
            flourish(w,p+X*k*(44+22*i)+Z*7, X*k*(34+9*i)+Z*(48-i*19),
                     12,w.teal if i%2 else w.verdigris,k==1)



def sill(w):
    # The 16:10 camera looks under the deck edge. Follow its lower flange
    # all the way down to the lighted railway, including the iron webs.
    w.section('20 · Riveted skirt and brackets')
    w.block('Underside of the span',V((600,-239,-44)),(1230,18,72),w.night,2)
    w.girder(V((0,-249,-39)),V((1200,-249,-39)),48,25,w.iron)
    for x in range(36,1200,144):
        p=V((x,-257,-27))
        w.block('Expansion straps',p,(29,14,53),w.rust,3)
        for z in (-13,15):
            w.stud(p-9*Y+z*Z,4)


def theatre(w):
    w.section('21 · Jury rail and raised walk')
    a=V((0,238,61))
    w.girder(a-40*Z,a-40*Z+1200*X,33,22,w.night)
    for z,finish,r in ((0,w.ink,7),(6,w.brass,2.5),(-31,w.teal,4)):
        w.pipe('Balcony rail',a+z*Z,a+1200*X+z*Z,r,finish)
    for x in range(23,1200,50):
        w.lathe('Baluster',V((x,238,0)),[(7,0),(6,8),(3,18),(4,47),(8,55),(8,63)],w.ink,8)
    # Two shallow galleries overlook the scales. The central arch opens on
    # the same railway viaducts and multiple city planes as the lower works.
    w.section('22 · Iron skylight and bay windows')
    for k in (-1,1):
        q=V((600+441*k,438,47))
        w.block('Jury gallery',q,(320,133,30),w.ink,6)
        w.block('Gilt sole',q-65*Y,(314,7,6),w.brass,1)
        w.girder(q-161*X-60*Y+41*Z,q+161*X-60*Y+41*Z,34,11,w.teal)
        for j in range(4):
            r=q-129*X+86*j*X+13*Z
            w.block('Jury bench',r+25*Z,(78,48,49),w.chain,4)
            w.arch(r+56*Z,37,w.rust,4,n=11)
            w.dial(r+56*Z+6*Y,36,w.velvet,12)
            w.stud(r+67*Z-3*Y,4)
    for depth,material in [(515,w.ink),(327,w.iron),(211,w.teal)]:
        top=w.face(600,-72,depth)
        for k in (-1,1):
            points=[top+X*k*551*sin(t)-Z*255*(1-cos(t))
                    for t in (i*pi/36 for i in range(19))]
            w.sweep('Curved truss',points,14,material,8)
            w.sweep('Skylight bead',[p-14*Y for p in points],3,w.brass,7)
            for r in points[2 if k==1 else 0::2]:
                w.stud(r-16*Y,3)
        for dx in (-308,-198,198,308):
            q=top+X*dx
            w.pipe('Casement support',q-Z*205,q-Z*16,5,material)
    w.girder(w.face(32,39,189),w.face(1168,39,189),26,27,w.ink)
    for x,name in ((210,'ALDER'),(600,'BIRCH'),(990,'CEDAR')):
        # The full ID controls cover these rear plaques on the wide shot.
        # Phones move the native controls below the scene, revealing the
        # cast station names in place on the suspension straps.
        plate=w.face(x,107,167)
        w.plaque(plate,204,41,'',w.teal)
        w.etch(plate-11*Y,name,22,w.chalk)
        for k in (-1,1):
            p=w.face(x+k*91,50,176)
            w.pipe('Suspension strap',p,p-51*Z,3,w.brass)
            for h in (5,33):
                w.dial(p-h*Z,9,w.rust,7)
                w.stud(p-h*Z-5*Y,4)
            w.block('Plate clamp',p-42*Z,(19,13,17),w.bright,3)
    clock(w)
    w.section('23 · Velvet, tiebacks and lamps')
    for k in (-1,1):
        a=w.face(600+502*k,-34,73)
        w.block('Proscenium',a,(210,51,61),w.ink,4)
        for z in (-26,-12,24):
            w.block('Proscenium trim',a+z*Z-Y*24,(217,12,6),w.brass,2)
        for j in range(7):
            w.stud(a+X*(j*31-93)-30*Y+4*Z,4)
    for k in (-1,1):
        q=V((600+k*569,49,0))
        w.support(q,493,w.night)
        footing(w,'curtain'+str(k),q,40,36)
        for j in range(8):
            # A full-shape fold. Its gathered throat defines the tied curtain.
            lower=q+Y*(81+(j%2)*9)-k*X*(j*11-17)
            neck=q+Y*73-k*X*(j*5-23)+213*Z
            top=lower-k*X*16*j+Z*425
            w.sweep('Crimson damask',[lower,lower.lerp(neck,.66)-k*14*X,neck,
                    neck.lerp(top,.5)+k*20*X,top],[21,13,8,19,27],
                    w.velvet if j%2 else w.port,10)
            if j in (0,7):
                w.sweep('Gilt running edge',[lower-16*Y,lower.lerp(neck,.66)-k*14*X-13*Y,
                        neck-Y*9,neck.lerp(top,.5)+k*20*X-Y*19,top-Y*26],2.8,w.brass,8)
        pull=q+Y*49+205*Z-X*k*25
        w.sweep('Tieback',[pull+k*X*67+12*Z,pull+X*k*22-Y*11,pull,pull-k*14*X-31*Z],
                5,w.bright,8)
        w.lathe('Fringe',pull-k*14*X-31*Z,[(13,-29),(10,-16),(4,-9),(8,-5),(4,0)],w.brass,12)
        arm=q+285*Z
        w.beam('Side light',arm,arm-k*X*48,8,12,w.brass,1.4)
        w.pipe('Finial',arm-k*X*48,arm-k*X*48-Z*29,3,w.bright)
        w.cage(arm-k*X*48-Z*52,15)
    for x in (406,794):
        lantern(w,x,107,169,13,w.rust)


def roots(w):
    w.section('24 · The roots above the Bench')
    for k in (-1,1):
        p=w.face(600,267,208)
        outline=[(0,0),(88,29),(169,41),(249,67),(306,70),(352,84),(394,113),(446,205)]
        curve=[p+k*X*dx+Z*z-Y*8*sin(i*1.3) for i,(dx,z) in enumerate(outline)]
        w.sweep('Root rib',curve,[34,23,17,14,13,11,8,3],w.elm)
        w.sweep('Root wire',[q-Y*(29-i*3) for i,q in enumerate(curve)],
                [4,4,3,3,2,2,1.8,1.1],w.bright)
        for i in (1,3,5):
            a=(curve[i+1]-curve[i]).normalized()
            w.barrel('Graft ferrule',curve[i],28-i*3,10,w.brass,a,10,1)
        for i in range(2,7):
            q=curve[i]
            flourish(w,q, k*X*(17+i*2)+Z*47,14,w.verdigris,k==1)
            flourish(w,q,k*67*X+Z*6,14,w.leaf,k==-1)


def scales(w):
    w.section('30 · Comparison bench and balance')
    base=V((600,108,0))
    footing(w,'hearing',base,131,96)
    w.plinth(base,100)
    w.lathe('Oaken seat',base,[(85,22),(84,28),(57,33),(38,58),(27,119),
            (19,171),(22,201)],w.elm,24)
    for h,r in ((32,64),(62,40),(165,26),(183,28)):
        w.barrel('Bell moulding',base+h*Z,r,6,w.bright,n=32,bevel=1.5)
    for i in range(12):
        t=i*tau/12
        u=cos(t)*X+sin(t)*Y
        w.sweep('Gilded flute',[base+u*r+h*Z for h,r in ((32,57),(58,38),(119,27),(161,21))],
                [4,2.8,2.4,1.8],w.brass,6)
    joint=base+218*Z
    for k in (-1,1):
        # Twin brackets under the frame, double straps over its crown and a
        # grooved clevis. Each wire actually meets the rolled rim of a pan.
        arch=[joint+k*i*X-Z*h for i,h in ((0,0),(47,-2),(103,1),(156,8),(178,16))]
        w.sweep('Balance arm',arch,[18,15,13,9,8],w.brass,12)
        w.sweep('Worn chord',[q-13*Y for q in arch],2,w.bright,7)
        q=joint-87*Z
        w.sweep('Knee of the scales',[q+X*k*15,q+X*k*48+Z*18,q+X*k*90+Z*37,
                q+X*k*127+Z*41,q+X*k*165+Z*29],[12,8,6,4,2],w.rust)
        tip=arch[-1]
        w.dial(tip,14,w.rust,18,12)
        w.dial(tip-12*Y,10,w.bright,10,8)
        w.stud(tip-18*Y,5,mat=w.iron)
        pan=tip-86*Z
        w.lathe('Forged pan',pan,[(4,-36),(21,-31),(42,-20),(61,-5),(62,-2),
                (58,0),(54,-6),(33,-19),(11,-24),(4,-24)],w.brass,32)
        w.barrel('Felt lining',pan-20*Z,31,3,w.velvet,n=32,bevel=1)
        bend(w,pan,60,0,tau,3.1,w.bright,X,Y,32)
        bend(w,pan-Z*18,33,0,tau,1.5,w.bright,X,Y,24)
        for j in range(12):
            t=j*pi/6
            u=cos(t)*X+sin(t)*Y
            w.pipe('Inlaid index',pan-18*Z+u*24,pan-18*Z+u*31,1.18,w.bright,6)
        w.barrel('Balance seal',pan-18*Z,10,2,w.rust,Z,10,.76)
        for t in (.5*pi,7*pi/6,11*pi/6):
            q=pan+61*(cos(t)*X+sin(t)*Y)
            w.pipe('Balance wire',tip,q,2.2,w.ink,7)
            w.pipe('Cable swage',q,q.lerp(tip,.13),3.1,w.bright,8)
            w.barrel('Hook',q,5,8,w.rust,n=8)
        w.barrel('Pan finial',pan-Z*36,9,12,w.bright,Z,8,1.1)
        w.barrel('Pin',pan-Z*42,4,7,w.rust,Z,8,1.1)
        w.cage(V((600+k*111,168,92)),11)
        w.lathe('Sconce bed',V((600+k*111,168,0)),[(18,0),(18,5),(8,14),
                (6,68),(11,74),(9,79)],w.iron)
    w.dial(joint,42,w.ink,40,32)
    q=w.porthole(joint-20*Y,40,w.teal)
    for k in (-1,1):
        flourish(w,q+3*w.VIEW+Z*2,k*X*20+Z*16,7,w.water,k==-1)
        w.sweep('Root crest',[q-2*Y+Z*3,q-2*Y-Z*6,q-2*Y+12*k*X-15*Z,
                q-2*Y+16*k*X-13*Z],[2.8,2.4,2,1],w.bright)
    w.stud(q-3*Y,5,mat=w.globe)
    for k in (-1,1):
        w.block('Seal bracket',base+k*54*X+Z*102-46*Y,(10,66,40),w.rust,2)
        w.pipe('Seal post',base+k*54*X+23*Z-69*Y,base+k*54*X+168*Z-69*Y,4,w.brass)
    a=base+147*Z-71*Y
    b=base+96*Z-71*Y
    w.block('Election reader',base+121*Z-58*Y,(184,20,103),w.teal,6)
    w.plaque(a,167,38)
    w.plaque(b,167,46,'',w.night)
    for state,label in [('online','ALDER ON'),('offline','ALDER OFF')]:
        switch(w,state,state=='online')
        w.etch(a-11*Y+X*8,label,14,w.chalk,wide=.65,tracking=.28)
        w.dial(a-12*Y-X*66,7,w.mint if state=='online' else w.red,3,12 if state=='online' else 4)
        if state=='offline':
            w.beam('Absent',a-15*Y-X*71-Z*5,a-15*Y-X*61+Z*5,2,2,w.chalk)
    for state,label in [('open','ROOT ?'),('alder','ROOT ALDER'),('birch','ROOT BIRCH')]:
        switch(w,state,state=='open')
        w.etch(b-11*Y,label,14.6,w.glass if state=='open' else w.mint,wide=.67,tracking=.29)
        if state!='open':
            # A seal swings into its cradle only when the prediction and
            # reasoning have both been checked for this hearing.
            v=b-18*Y-28*Z
            w.dial(v,15,w.red,6,14)
            w.dial(v-4*Y,11,w.carmine,5,14)
            w.etch(v-7*Y,label[5],13,w.chalk)


def master(w):
    """Room-scale Switchmaster in the same oilskin, cap and spectacles."""
    w.section('31 · Stand of the Clerk')
    p=w.ground(180,370)
    w.plinth(p,56)
    footing(w,'bench',p,74,52)
    o=p-45*Y+57*Z
    w.block('Half lectern',o-19*Z,(91,29,38),w.elm,4)
    w.block('Reading edge',o,(109,41,7),w.brass,2)
    w.block('Court papers',o+Z*4,(66,37,3),w.paper,1)
    for k in (-1,1):
        w.barrel('Blank roller',o+X*34*k+Z*8,6,37,w.paper,Y,10,1)
    for j in range(6):
        a=o+X*(-21+j%3*2)+Y*(j*4.5-13)+Z*6
        w.pipe('Ink',a,a+X*(33 if j%2 else 43),.7,w.chain,5)
    w.section('C07_resident_CH01')
    up,n=w.UP,w.VIEW
    skin=w.finish('Walnut skin','bd6941',.04,.64)
    hair=w.finish('Silver curls','d8cac5',.08,.65)
    for k in (-1,1):
        r=p+k*13*X+23*Z
        w.lathe('Laced boot',r,[(10,0),(12,4),(9,13),(9,32)],w.ink,10)
        w.barrel('Turned cuff',r+19*Z,11,4,w.brass)
    w.lathe('Teal greatcoat',p,[(32,44),(33,50),(27,65),(32,82),(19,90),
            (14,97)],w.teal,18)
    w.barrel('Piping',p+47*Z,33,3,w.bright,n=16)
    for k in (-1,1):
        sh=p+X*k*28+82*Z
        elbow=sh+k*X*12-16*Z-13*Y
        hand=o+X*k*39+Z*11
        w.sweep('Sleeve',[sh-X*k*8+Z,sh,elbow,hand],[14,14,11,8],w.teal)
        w.pipe('Wrist braid',hand.lerp(elbow,.2),hand.lerp(elbow,.36),10,w.bright)
        ball(w,'Knuckles',hand,(9,8,8),skin)
        w.sweep('Gold lapel',[sh-21*Y,p+X*k*16-29*Y+82*Z,p-30*Y+64*Z],2,w.bright)
    w.lathe('Cravat',p,[(20,80),(25,87),(21,94),(16,99)],w.red,16)
    w.dial(p-25*Y+85*Z,6,w.bright,5,10)
    head=p+116*Z
    ball(w,'Coiffure',head-5*n+Z*3,(31,28,29),hair,10,22)
    ball(w,'Twist',head+26*X-18*n+up*8,(15,17,14),hair)
    ball(w,'Face',head+n*5,(25,25,27),skin,12,24)
    for k in (-1,1):
        ball(w,'Ear',head+k*25*X+n*7,(5,6,8),skin)
        ball(w,'Pearl drop',head+k*25*X+n*11-up*8,(3,3,4),w.globe,6,8)
        eye=head+n*29+k*10*X+up*2
        ball(w,'Eye',eye,(5.3,4,3.5),w.ivory,7,10)
        ball(w,'Iris',eye+n*3+X,(3.4,2.7,3.4),w.coal,7,10)
        ball(w,'Spark',eye+n*5+X*2+up,(1.2,1.2,1.2),w.chalk,5,6)
        bend(w,eye+n*5,8.5,0,tau,1.25,w.bright,X,up)
        w.sweep('Brow',[eye-k*X*7+up*9,eye+up*(12 if k==1 else 11),
                eye+k*X*7+up*9],[1,2,1],w.ink,6)
    w.pipe('Spectacles',head+n*33+up*3-X*3,head+n*33+up*3+X*3,1.4,w.bright)
    ball(w,'Nose',head+n*32-up*4,(3.9,4,4),skin)
    w.sweep('Smile',[head+n*29+X*i-up*(11-.07*i*i) for i in (-7,-4,0,4,7)],
            [1.2,1.65,1.6,1.5,1],w.carmine)
    cap(w,head+up*19,32,w.teal,w.brass,w.glass)


def tower(w,x,sign):
    """A tiered, blind BSSID beacon. Its stationary hood means presence
    only. No animation or green light implies authorization or arrival."""
    p=V((x,158,0))
    side='WEST A1' if sign==-1 else 'EAST A2'
    footing(w,side,p,87,58)
    w.plinth(p,65)
    w.lathe('Beacon pedestal',p,[(45,22),(42,26),(35,33),(21,97),
            (23,138),(27,155),(24,211)],w.teal,16)
    for k in (-1,1):
        q=p+k*36*X
        w.beam('Diagonal',q+Z*28,p-k*36*X+Z*131,8,11,w.ink,1.6)
        w.beam('Foot rib',p-14*Y+k*45*X+Z*23,p-14*Y+Z*117+k*21*X,10,14,w.brass,2)
        w.pipe('Feed pipe',q+Z*21,q+Z*137,5,w.rust)
        for z in (31,56,116,141):
            w.barrel('Joint',q+Z*z,8,7,w.bright,Z,10,1.2)
    for h,r,length,m in ((35,41,9,w.brass),(58,33,7,w.ink),(97,26,6,w.brass),
                        (139,44,15,w.ink),(184,33,8,w.ink),(206,28,12,w.brass)):
        w.barrel('Mast coupling',p+Z*h,r,length,m,Z,18,2.1)
    socket=w.porthole(p+78*Z-Y*29,21,w.iron)
    w.dial(socket,10,w.rust,4,8)
    w.dial(socket-3*Y,6,w.brass,4,6)
    w.stud(socket-6*Y,3,mat=w.bright)
    w.plaque(p+sign*18*X+164*Z-Y*35,133,41,side,w.night)
    m=p+Z*204
    w.lathe('Antenna shaft',m,[(24,0),(20,12),(13,35),(10,104),(8,129)],w.rust)
    for j in range(3):
        v=m+Z*(21+j*29)
        a=80-j*15
        w.pipe('Horizontal dipole',v-X*a,v+X*a,6.8,w.brass)
        w.barrel('Mast collar',v,21-j*2,18,w.teal,Z,12,2)
        for k in (-1,1):
            w.barrel('Antenna boss',v+X*k*a,9,11,w.iron,X,10,2)
            w.barrel('End insulator',v+X*k*(a+6),7,6,w.bright,X,10,1)
            for i in range(3):
                w.barrel('Ivory rib',v+X*k*(28+6*i),8.5,3,w.ivory,X,10)
    hood=m+118*Z
    w.cage(hood,11)
    w.line(m+X*sign*41,m-X*sign*140+Z*40,82,3.2,w.ink)
    w.line(p+Z*72,p-X*sign*122+Z*131,37,6,w.ink)
    w.line(p-3*Y+Z*74,p-3*Y-X*sign*122+Z*133,37,2.1,w.bright)


def vane(w,p):
    w.barrel('Crown stud',p,10,18,w.brass,n=10,bevel=2)
    w.pipe('Weather arrow',p+X*67,p-X*71,3,w.ink)
    for k in (-1,1):
        w.beam('Arrow head',p+X*74,p+X*49+k*18*Z,6,8,w.bright,1)
        flourish(w,p-35*X,Z*k*20-X*37,8,w.rust,k==1)
    ball(w,'Weathercock',p+15*Z,(8,8,9),w.bright)


def roost(w,k):
    """A dormer cut into courses of blue slate, capped by a weather bird."""
    p=V((600+480*k,377,-41))
    w.block('Loft walls',p+78*Z,(205,145,156),w.iron,5)
    r=p+Z*156
    # The courses slip over the one below. Each hip has a rolled seam.
    for side in (-1,1):
        for j in range(6):
            a=r+X*side*(116-19*j)+Z*(16*j)
            for l in range(6):
                q=a+Y*(34*l-85)+Z*(l%2)*.74
                w.beam('Welsh slate',q,q-X*side*24+Z*19,7,33,
                       w.slate[(l+j)%3],1.2)
            w.pipe('Hip flashing',a-Y*102,a-X*side*22+Z*18-Y*102,4,w.brass)
    w.pipe('Ridge tile',r-Y*107+Z*95,r+Y*108+Z*95,8,w.rust)
    for j in (-1,0,1):
        q=p+X*j*62-Y*74+Z*82
        w.dial(q,27,w.chain,8)
        w.dial(q-5*Y,22,w.brass,6)
        w.dial(q-9*Y,19,w.ink,4)
        w.arch(q-Y*11,24,w.bright,2,n=10)
        for k2 in (-1,1):
            w.pipe('Shelf bracket',q+X*k2*16-Y*8-Z*45,q+X*k2*16-Y*39-Z*22,3,w.rust)
        w.block('Landing board',q-Y*25-Z*21,(53,36,5),w.planks[1],1)
    fin=p+Z*251
    w.lathe('Weather mast',fin,[(14,0),(14,11),(5,18),(5,65)],w.rust)
    w.barrel('Collar',fin+Z*27,9,9,w.brass,n=10,bevel=2)
    if k==1:
        w.barrel('Weather cap',fin+Z*66,7,9,w.bright,n=8,bevel=1)
    else:
        w.barrel('Mast cap',fin+Z*66,7,9,w.bright,n=8,bevel=1)
        a=fin+Z*21+X*80
        w.beam('Vane arm',fin+Z*31,a,5,7,w.brass,1.1)
        w.pipe('Vane pivot',a-Z*21,a+Z*12,3,w.ink)
        vane(w,a-Z*19)
    for k2 in (-1,1):
        w.pipe('Ledge',p+X*k2*87-Y*65,p+X*k2*87-Y*65+Z*156,8,w.rust)


def loft(w):
    w.slate=[w.finish('Slate '+str(i),colour,.17,.64) for i,colour in
             enumerate(('295468','3a5869','345669'))]
    w.section('10 · Relay towers in the mist')
    for j,x in enumerate((235,473,729,988)):
        m=w.sky[j%2+1]
        p=w.face(x,225,734)
        w.lathe('Relay',p,[(35,0),(14,120),(10,157),(3,246)],m,7)
        for k in (-1,1):
            w.pipe('Distant cable',p+209*Z,p+X*k*106,1.1,m,5)
        for i in range(3):
            q=p+Z*(126+22*i)
            w.beam('Relay arm',q-X*(39-8*i),q+X*(39-8*i),6,4,m)
        w.barrel('Flashing',p+248*Z,3.4,6,w.window,n=7)
    for k in (-1,1):
        for j in range(4):
            p=w.face(600+k*(185+j*29),57-6*j+11*(j%2),781+24*j)
            for r in (-1,1):
                w.sweep('Distant swift',[p,p+r*7*X+Z*7,p+r*15*X+Z*5],[1,2,.1],w.sky[3],4)
    w.section('21 · Courier roost and feathered parapet')
    for k in (-1,1):
        roost(w,k)
        p=V((600+568*k,22,0))
        w.support(p,433,w.iron)
        footing(w,'harness'+str(k),p,36,33)
        for z,r in ((86,20),(231,20),(368,21)):
            w.barrel('Cable trunk',p+Z*z,r,16,w.brass,Z,10,1.2)
            w.stud(p-19*Y+z*Z,4)
        q=p+306*Z
        if k==-1:
            w.beam('Gallows bracket',q,q-k*X*64,10,13,w.rust,1)
            w.beam('Knee bracket',q-Z*38,q-k*X*38,7,9,w.iron,1.2)
            w.pipe('Lamp cord',q-k*X*57,q-k*X*57-36*Z,3,w.ink)
            w.cage(q-k*X*57-61*Z,16)
        w.beam('Cable head',p+405*Z,p+405*Z+86*Y,13,12,w.brass,2)
        w.beam('Mast head',p+364*Z,p+405*Z+86*Y,8,9,w.iron,1)
        # A lower lamp marks the return cable at the near edge of the deck.
        r=V((600+k*554,-159,0))
        w.barrel('Newel shoe',r+6*Z,23,12,w.rust,Z,12,2)
        w.barrel('Lip',r+10*Z,24,5,w.bright,Z,12,1)
        w.lathe('Newel',r,[(15,11),(12,29),(9,73),(15,82)],w.iron)
        w.barrel('Newel cap',r+82*Z,17,8,w.brass,Z,12,1)
        w.cage(r+99*Z,10)
        footing(w,'newel'+str(k),r,31,24)
        w.line(r+Z*66,p+Z*86,18,3.5,w.brass)
        w.line(r+Z*48,p+Z*66,23,2.9,w.ink)
    for z,r,finish in [(67,7,w.brass),(60,6,w.ink),(27,3,w.rust)]:
        w.pipe('Parapet',V((0,249,z)),V((1200,249,z)),r,finish,8)
    for j in range(17):
        p=V((40+70*j,249,0))
        w.lathe('Stand',p,[(10,0),(9,5),(4,12),(4,57),(8,66)],w.iron,8)
        for k in (-1,1):
            flourish(w,p+15*Z,Z*41+k*X*31,9,w.verdigris if k==1 else w.teal,k==1)
    for i in range(3):
        a=V((30,103,410-i*25))
        w.line(a,a+1140*X,92-i*19,4.7 if i==0 else 2.8,w.ink if i%2==0 else w.brass)
    for k in (-1,1):
        tower(w,600+k*274,k)
    w.section('22 · The sign above the wires')
    p=w.face(600,62,89)
    for k in (-1,1):
        q=p+73*k*X
        w.pipe('Upright',q,q+Z*221,4,w.ink)
        w.barrel('Sign clamp',q+Z*34,8,15,w.brass,Z,10,1)
        for j in range(3):
            a=p+k*X*(101+j*2)-Z*(j*12-8)
            flourish(w,a,k*X*(74-j*9)+Z*(34-j*17),8,
                     w.verdigris if j==1 else w.teal,k==1)
    w.plaque(p,225,48,'IRON POST',w.night)


def needle(w,q,opened):
    t=pi*.21 if opened else pi*.79
    v=cos(t)*X+sin(t)*Z
    w.pipe('Needle',q-v*7,q+v*38,4,w.red if opened else w.zinc,9,.75)
    w.dial(q-4*Y,8,w.rust,6,10)
    w.stud(q-8*Y,5,mat=w.bright)


def register(w):
    """Raised gauges. Amber shutters signify unread, never a failed hop."""
    p=w.face(600,261,60)
    w.block('Post register',p+13*Y,(388,40,167),w.ink,8)
    w.block('Burnished surround',p-5*Y,(380,7,160),w.brass,3)
    w.block('Register face',p-10*Y,(369,5,149),w.teal,2)
    for k in (-1,1):
        for i in range(5):
            r=p+k*X*183+Z*(i-2)*32
            w.stud(r-16*Y,3.5)
        r=p+k*X*194
        w.barrel('Paper spool',r,12,96,w.rust,Z,10,1)
        for h in (-47,47):
            w.barrel('Spool end',r+Z*h,16,9,w.bright,Z,12,2)
    # Independent shutters prevent success in one stage from lighting
    # the receipt lens for another stage. All words are real raised forms.
    stations=[(-114,33,124,'RADIO'),(9,33,103,'SWIFT 11'),(123,33,99,'WLAN VID'),
              (-87,-39,160,'AIR ACK'),(87,-39,160,'DESK W1')]
    beds=[]
    for dx,dz,width,label in stations:
        q=p+dx*X+dz*Z-16*Y
        w.block('Shutter surround',q,(width+4,8,65),w.rust,3)
        w.block('Shutter trim',q-4*Y,(width+1,5,62),w.brass,2)
        w.block('Shutter',q-7*Y,(width-2,4,59),w.night,1.34)
        w.etch(q-10*Y+14*Z,label,11.8,w.paper,wide=.64,stroke=.16,tracking=.28)
        # A warm interior and dark rebate behind the register shutters.
        # The lower signals sit in independently stamped metal bezels.
        centre=q-11*Y-12*Z
        if dz>0:
            w.block('Recessed backing',centre+1.8*Y,(width-5,3,27),w.coal,.9)
            w.pipe('Gilt divider',centre-width*.46*X+Z*13,
                   centre+width*.46*X+Z*13,.8,w.brass,5)
            if dx==123:
                for k in (-1,1):
                    w.barrel('Indicator drum',centre+Y*19+X*30*k,20,14,
                             w.slate[0],X,12)
        else:
            for k in (-1,1):
                w.stud(q+X*k*(width/2-8)-Y*10+Z*15,2.3)
            a=centre-X*34
            w.dial(a+Y*2,15.5,w.bright,5,18)
            w.dial(a-Y,13.5,w.ink,3,18)
            w.arch(a-Y*3,14,w.brass,1.55,1.06*pi,1.91*pi,11)
            centre+=Z*3-Y*5
        beds.append(centre-Y)
    for state,i,value in [('unknown',0,'?'),('excellent',0,'EXCELLENT'),
                          ('closed',1,'?'),('absent',1,'NONE'),('pending',1,'WEST WAIT'),
                          ('west',1,'WEST'),('east',1,'EAST'),
                          ('covered',2,'?'),('ten',2,'10'),('twenty',2,'20')]:
        switch(w,state,value=='?')
        q=beds[i]
        w.etch(q-Y*2,value,11.4 if state=='pending' else 12.9 if len(value)>5 else 17,w.glass if value=='?' else w.chalk,
               wide=.62,stroke=.16,tracking=.29)
        if i==0:
            needle(w,V((600,89,263)),value!='?')
    for state,indices,value in [('idle',(3,4),'?'),('ack',(3,),'YES'),('silent',(3,),'NO'),
                                ('receipt',(4,),'YES'),('empty',(4,),'NO')]:
        switch(w,state,state=='idle')
        colour=w.glass if state=='idle' else w.mint if value=='YES' else w.ivory
        if 4 in indices:
            post=V((1084,102,115))
            if value=='YES':
                w.block('Letter at the desk',post,(49,7,29),w.paper,2)
                for k in (-1,1):
                    w.beam('Envelope fold',post+X*k*24+Z*14-Y*4,post-Y*4,
                           2.4,1.8,w.chain)
                w.dial(post-Y*5,5,w.red,3,10)
            else:
                w.etch(post,'?' if value=='?' else '-',21,colour)
        for index in indices:
            q=beds[index]-X*34

            w.etch(q+X*50,value,17.5,colour)
            if value=='YES':
                w.sweep('Confirmation',[q-X*8,q-X*3-7*Z,q+X*10+9*Z],2.4,w.mint)
            elif value=='NO':
                w.pipe('No event',q-X*9,q+X*9,2.5,w.ivory)
            else:
                w.arch(q,7,w.glass,1.3,0,tau,16)


def instrument(w):
    w.section('31 · Register bed and signal drum')
    w.bench(600,401,38,167,91,w.teal)
    footing(w,'register',V((600,85,0)),241,91)
    w.block('Drum housing',V((600,125,164)),(349,103,151),w.teal,11)
    w.block('Shoulder',V((600,124,229)),(326,94,25),w.brass,5)
    w.block('Raised lid',V((600,133,242)),(300,86,16),w.ink,4)
    for k in (-1,1):
        x=600+k*112
        q=V((x,131,250))
        w.block('Copper radiator',q,(46,63,39),w.rust,4)
        for j in range(6):
            a=q+Z*(j-2)*7
            w.block('Radiator fin',a,(52,66,4),w.brass,1.4)
        for i in (-1,1):
            w.pipe('Contact',q+X*i*14,q+X*i*14+35*Z,4.5,w.ivory)
        p=V((600+k*156,151,0))
        w.pipe('Lower feed',p+64*Z,p+k*68*X+64*Z,6,w.ink)
        bend(w,p+k*68*X+79*Z,15,-pi/2,0,6,w.ink,X*k,Z)
    # Needle sweeps over the signal scale only when the beacons are read.
    p=V((600,125,263))
    w.dial(p,64,w.ink,55,32)
    q=w.porthole(p-12*Y,57,w.paper)
    w.arch(q,36,w.rust,2.8,.12*pi,.88*pi,22)
    for j in range(17):
        t=(.14+.72*j/16)*pi
        v=cos(t)*X+sin(t)*Z
        w.pipe('Meter tick',q+v*(22 if j%4==0 else 30),q+v*34,1.3,w.ink,6)
    register(w)


def desk(w):
    w.section('32 · The receiving desk')
    p=V((1084,163,0))
    footing(w,'desk',p,69,51)
    w.plinth(p,53)
    w.lathe('Receipt stand',p,[(36,22),(31,28),(17,44),(14,69),(22,77),(36,84)],
            w.rust,16)
    w.block('Dispatch box',p+Z*111,(104,85,72),w.teal,8)
    for z in (79,144):
        w.block('Dispatch lid',p+Z*z,(110,92,8),w.brass,2)
    w.porthole(p-42*Y+Z*110,34,w.night)
    for k in (-1,1):
        for j in range(3):
            r=p+X*k*34+Y*10+Z*149
            w.pipe('Striped lid',r+X*k*(j-1)*6-Y*32,r+X*k*(j-1)*6+Y*18,1.3,w.rust,6)
    w.plaque(p+Z*57-Y*42,116,34,'DESK 20')
    for k in (-1,1):
        q=p+X*k*42-Y*41+Z*114
        w.barrel('Box corners',q,8,59,w.brass,Z,10,1.2)
        w.stud(q-Y*7,4,mat=w.globe)
    q=p+Z*166
    w.cage(q,12)
    w.line(p+66*Z,p-X*175+Z*57,29,5,w.ink)
    w.line(p-2*Y+67*Z,p-X*175-2*Y+Z*58,29,2,w.brass)


def keeper(w):
    """Spectacled owl, standing with both feet around the brass roost."""
    p=w.ground(177,373)
    up,n=w.UP,w.VIEW
    w.section('33 · Keeper perch')
    footing(w,'keeper',p,64,42)
    w.plinth(p,53)
    for k in (-1,1):
        w.pipe('Perch upright',p+X*k*31+22*Z,p+X*k*31+36*Z,8,w.rust)
    w.barrel('Keeper perch',p+35*Z,8,94,w.brass,X,14,1.5)
    w.barrel('Crossbar',p+35*Z-Y*22,8,96,w.brass,X,14,1.5)
    for k in (-1,1):
        w.pipe('Tongue',p+X*k*31+33*Z,p+X*k*31+33*Z-Y*22,8,w.rust)
    w.section('C08_resident_CH21')
    chest=p+Z*71
    ball(w,'Dark flight coat',chest,(37,27,40),w.ink,10,20)
    ball(w,'Feather ruff',chest-14*Y,(27,16,32),w.paper,9)
    for k in (-1,1):
        for j in range(3):
            a=p+X*(k*14+6*j-6)+35*Z-Y*22
            bend(w,a,10,-.1*pi,.84*pi,3.9,w.bright,-Y,Z,7)
            w.pipe('Curled claw',a-Y*9+3*Z,a-Y*9-Z*4,2.1,w.chain,6,.5)
        wing=chest+X*k*30+5*Y
        ball(w,'Folded wing',wing,(14,22,34),w.teal,9,16)
        for j in range(3):
            a=wing+n*19+X*k*(7-j*7)+Z*6
            flourish(w,a,k*X*3-up*(25+j*4),5,w.verdigris if j%2 else w.teal,k==1)
    w.lathe('Crimson post scarf',p,[(28,77),(34,82),(36,91),(29,95)],w.velvet,18)
    w.barrel('Scarf binding',p+82*Z,34,3,w.bright,Z,18)
    q=p+81*Z-Y*37
    w.dial(q,9,w.bright,5,4)
    w.dial(q-4*Y,6,w.red,4,4)
    head=p+Z*121
    ball(w,'Owl',head,(40,31,35),w.elm,11,22)
    for k in (-1,1):
        flourish(w,head+X*k*21+up*7,k*19*X+up*25,13,w.ink,k==1)
        eye=head+n*23+X*k*16
        ball(w,'Ear disc',eye,(20,13,21),w.paper,10)
        w.barrel('Eyepiece',eye+n*10,16.5,5,w.bright,n,18,1.4)
        w.barrel('Iris',eye+n*13,13,4,w.glass,n,18,1)
        w.barrel('Pupil',eye+n*16+X*2,10,4,w.coal,n,16,1)
        ball(w,'Catchlight',eye+n*18+X*6+up*4,(3,3,3),w.chalk,6,8)
        ball(w,'Catchlight',eye+n*18-X+up,(1.3,1.3,1.3),w.chalk,5,6)
        for i in range(3):
            v=head+X*k*(6+i*5)+n*28-up*(16-i*2)
            w.pipe('Facial line',v,v-X*k*2-up*4,1,w.chain,5,.56)
    w.pipe('Beak',head+n*34-up*8,head+n*39-up*18,5.4,w.bright,8,.7)
    cap(w,head+up*24,36,w.teal,w.rust,w.globe)


def swift(w):
    """A banked courier. The leg ring identifies the Swift, not a radio."""
    w.section('C08_resident_CH20')
    p=w.face(1006,135,138)
    up,n=w.UP,w.VIEW
    wing=w.finish('Swift blue','173248',.12,.43)
    w.sweep('Flight silhouette',[p-X*21+up*8,p-X*6,p+13*X-up*5,p+39*X-up*12],
            [9,14,11,3],wing,12)
    ball(w,'Breast',p+3*X+n*6-up*4,(14,8,10),w.ivory,8)
    ball(w,'Head',p-17*X+up*6,(13,13,13),wing,9)
    eye=p-X*21+up*10+n*11
    w.pipe('Bill',p-X*26+up*7,p-X*40+up*7,6,w.bright,7,.5)
    ball(w,'Aureole',eye,(5.4,5.4,5.4),w.glass)
    ball(w,'Iris',eye-X*1.6+n*4,(3.2,3.2,3.2),w.coal)
    ball(w,'Glint',eye-X+n*6+up*1.5,(1.1,1.1,1.1),w.chalk,5,6)
    for k in (-1,1):
        base=p+X*4-n*4
        elbow=p+k*X*7+up*33+n*11*k
        tip=elbow+X*(49+16*k)+up*(18+k*10)
        w.sweep('Wing bone',[base,elbow,tip],[10,8,1.4],wing,10)
        for j in range(4):
            a=base.lerp(elbow,1-j*.22)
            flourish(w,a,tip-up*(11*j+3)-a,6,w.teal if j==3 else wing,k==1)
        flourish(w,p+X*28-up*8, X*39+up*(12*k-6),5,wing,k==1)
    w.pipe('Swift leg',p+X*12-up*8,p+X*15-up*24,2.8,w.brass,7)
    w.block('Leg band',p+X*15-up*20+n*2,(26,11,18),w.red,2)
    w.etch(p+X*15-up*20+n*2-Y*7,'11',11,w.chalk)


def furnish(w):
    # Remove zero-length strokes in these station punches before extrusion.
    w.glyphs['2']='0110304142230444'
    w.glyphs['?']='0110304122 2324'
    sill(w)
    w.velvet=w.finish('Crimson velvet','a12228',.02,.75)
    w.port=w.finish('Port silk','661f28',.11,.54)
    if w.code=='C07':
        theatre(w)
        roots(w)
        scales(w)
        master(w)
        seat(w,81,[
            (600,108,178),(600,19,64),(1019,138,76),(425,108,95),
            (777,108,95),(180,68,61),(911,192,118),(102,174,189),
            (988,110,128),(1140,45,48),(948,184,46),(63,58,20)])
    else:
        loft(w)
        instrument(w)
        desk(w)
        keeper(w)
        swift(w)
        seat(w,93,[
            (326,158,85),(874,119,154),(600,53,108),(395,97,93),
            (600,96,263),(743,123,126),(1021,126,239),(795,173,262),
            (874,148,222),(458,126,167),(1089,119,132),(200,377,212)])
