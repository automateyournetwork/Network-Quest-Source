# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Workshop drawings for Threshold Customs, Frame Foundry and the Exchange.

All drawings use the 20 m, 29 degree T107 room cameras. Face coordinates
are in sixtieths of a metre. Hardware, cut letters and punched paper are
separate parts so a native model can be serviced without the drawings.
"""
from math import pi, tau, sin, cos
from metalwork import (
    O, X, Y, Z, V, U, F, SIDES, p, wall, deck, rim, mesh, box, panel, beam, plate,
    turned, disc, rod, wire, arc, stud, foot, trim, section, etch,
)


def bench(x, y, height=84):
    return V((x-600, y, height))


def facing(at, outer, inner, bed='ink'):
    """Counterbored brass bezel with a separate inset and four screw heads."""
    disc('Iron backing',at,outer,8,'coal',n=28)
    disc('Burnished lip',at+F*4,outer-1,4,'gold',n=28)
    disc('Recess',at+F*6,inner+1,3,'copper',n=28)
    disc('Face',at+F*7,inner,2,bed,n=28)
    for i in range(4):
        stud(at+F*6+rim((i+.5)*pi/2,(outer+inner)/2),min(2,(outer-inner)*.23),'iron')
    return at+F*8.4


def snail(at, r, height, turns):
    wire('Music wire',[at+rim(i*pi/6,r,Y)+Z*(height*i/(turns*12)) for i in range(turns*12+1)],
         min(1.2,r*.18),'gold',6)


def rivets(at, xs, ys, size=1.6):
    for x in xs:
        for y in ys:
            stud(at+p(x,y),size)


def letter(at, w):
    panel('Envelope stock',at,(w,w*.58,2.8),'vellum',1.2)
    for k in SIDES:
        rod('Fold',at+p(0,-w*.07,1.7),at+p(k*w*.46,w*.24,1.7),.65,'elm')
    disc('Wax',at+p(0,-w*.07,2),w*.12,2,'seal',n=9)


def crest(at, r):
    points=[at+rim(pi/2+i*tau/3,r) for i in range(3)]
    for i,q in enumerate(points):
        rod('Link',q,points[(i+1)%3],.105*r,'gold')
        disc('Terminal',q+F*.75,.32*r,2,'gold',n=10)
        stud(q+F*2,.17*r,'glass')


# Customs. Keep a prior loan on its own ticket. The carrier and meter
# retain their separate readings even with the punch clock removed.
def stamp():
    foot(O,32,27)
    box('Foot block',Z*4,(51,37,8),'teal',3)
    box('Ink stone',Z*9,(47,32,4),'brass',1.5)
    q=Z*24-Y*18
    panel('Tilted slip',q,(45,30,4),'vellum',1.6)
    etch(q+p(-9,0,2.5),'L1',10,'ink',stroke=.17)
    for k in SIDES:
        rod('Press standard',X*k*21+Y*9+Z*6,X*k*21+Y*9+Z*53,3,'brass')
    box('Slide',Y*7+Z*52,(50,19,9),'iron',3)
    turned('Pear handle',Z*55,[(6,0),(10,4),(8,10),(13,21),(13,26),(9,31),(4,32)],'elm')
    disc('Ferrule',Z*62,10,5,'gold',Z)
    rod('Ram',Z*25,Z*57,5,'steel')
    disc('Stamp',Z*38,15,7,'brass',Z)
    snail(Z*41,8,9,3)
    section('Crossed from the Underworld','crossing',False)
    disc('Threshold impression',q+p(10,0,4),10.4,4,'seal',n=12)
    crest(q+p(10,0,7),6)


def holder():
    # A self-contained carrier in front of the original press bed. The
    # sixteen wells are two bytes, shown most significant digit first.
    panel('Receiver shoe',O,(161,63,12),'coal',4)
    panel('Strap',F*6,(157,59,4),'brass',1.8)
    panel('Hard rubber',F*8,(151,54,3),'teal',1)
    for k in SIDES:
        q=p(k*73,0,13)
        disc('Strip roller',q,7,54,'copper',U,12)
        for j in SIDES:
            disc('Axle cap',q+j*25*U,8,6,'gold',U,10)
            stud(q+j*25*U+F*8)
    panel('Feed strip',F*11,(133,49,3),'ivory')
    for j,(octet,code) in enumerate(((0x4e,'4E'),(0x51,'51'))):
        q=p(j*64-32,4,13)
        etch(q,code,20,'night',stroke=.16)
        for i,bit in enumerate(format(octet,'08b')):
            disc('Punch '+bit,q+p((i-3.5)*7,-20),2.36,1.6,'ink' if bit=='1' else 'oak',n=10)
            if bit=='0':
                disc('Unpunched',q+p((i-3.5)*7,-20,1.1),1.55,1,'vellum',n=9)
    panel('Centre score',F*13,(1.4,41,1),'copper',.4)


def loupe():
    a=p(40,-22)
    beam('Swing arm',a,p(14,-11),7,6,'brass',1.3)
    rod('Ebon grip',a,p(20,-14),5,'elm',n=10)
    disc('Grip ring',a,6,4,'gold',(a-p(20,-14)).normalized())
    disc('Latch',a,5,11,'iron')
    stud(a+F*6,3)
    face=facing(O,25,20,'teal')
    arc('Light in glass',face+F*1.6,17,1,'glass',pi*.18,pi*.78,steps=15)
    etch(face,'51',13)
    panel('Q sight',p(0,-11,9),(16,2,1.5),'gold')


def clip():
    foot(O,27,15)
    box('Spring bed',Z*3,(43,23,6),'iron',2.3)
    post=Z*49
    beam('Backstay',Y*6+Z*5,post,5,6,'copper')
    panel('Loan tablet',Z*27,(43,44,5),'ink',2)
    for k in SIDES:
        panel('Edge',Z*27+p(k*19,0,3),(2,41,2),'brass',.6)
    a=post+F*6
    disc('Grip hinge',a,4,28,'gold',X,12)
    for j in range(4):
        disc('Spring turn',a+X*(j*4-6),5,2,'iron',X,10)
    wire('Clip bale',[a+p(-10,0),a+p(-13,15),a+p(-10,19),a+p(10,19),a+p(13,15),a+p(10,0)],1.6,'gold')
    section('Borrowed equipment','loan',False)
    q=Z*27+F*6
    plate('Torn loan tag',q,[(-20,-25),(0,-19),(20,-25),(20,18),(-20,18)],2,'vellum')
    etch(q+p(0,4,1.5),'E02',10,'night',stroke=.18)
    panel('Borrowed band',q+p(0,-8,2),(38,5,2),'seal')


def turnstile():
    foot(O,37,27)
    box("Anchor",Z*2,(52,42,4),"coal",1.2)
    turned('Floor casting',O,[(28,0),(25,6),(17,10),(15,35),(18,40)],'teal',n=10)
    for h,r in ((5,26),(14,17),(34,18)):
        disc('Collar',Z*h,r,4,'brass',Z,12)
    q=Z*30-Y*19
    for i in range(3):
        v=rim((i+.25)*tau/3,1)
        a=q+v*15
        b=q+v*29+F*11
        rod('Gate arm',q,b,4,'steel')
        rod('Ivory grip',a,b,4.5,'ivory')
        stud(b,4.5,'brass',v)
    a=facing(q,18,13,'teal')
    etch(a,'R12',8,wide=.58)
    for k in SIDES:
        wire('Reversible catch',[a+p(k*7,k*6),a+p(k*5,k*8),a+p(-k*3,k*8)],1,'gold')


def sign():
    for k in SIDES:
        rod('Hanger',p(k*70,9,-4),p(k*71,44,-13),3,'iron')
        disc('Hanger swivel',p(k*70,17),7,9,'copper')
        for j in range(2):
            plate('Wing',p(k*92,8-j*9),[(-20,-3),(14,-3),(20,3),(-14,3)],5,
                  'brass' if j else 'gold')
    q=trim(O,175,37)
    etch(q+X*15,'CUSTOMS',16,stroke=.15)
    crest(q-X*61+F*2,11)
    rivets(q,(-80,80),(-11,11))


def lantern():
    # Protective cage and replaceable Fresnel cartridge. Read through
    # its central aperture to the existing mechanical flag underneath.
    for k in SIDES:
        beam('Pivot yoke',p(k*70,-52,-24),p(k*70,12,-23),10,15,'iron',2)
        a=p(k*66,1)
        disc('Beaded hinge',a,13,16,'copper',n=12)
        disc('Cap nut',a+F*9,9,6,'gold',n=6)
        stud(a+F*13,4,'coal')
        wire('Guard',[p(k*26,-51),p(k*53,-39),p(k*58,-16),p(k*57,28),p(k*37,53)],
             [4,5,7,6,4],'teal',10)
    for r,d,m in ((55,5,'ink'),(58,2,'gold'),(51,2.6,'brass')):
        arc('Lens retaining ring',F*(59-r)*.6,r,d,m,steps=40)
    for i in range(12):
        stud(F*5+rim(i*tau/12,55),2.5,'steel')
    arc('Glass arc',F*6,47,1.6,'glass',.72*pi,1.23*pi)
    a=trim(p(0,56,7),70,18)
    etch(a,'LINK',11)
    for state,label in [('glass_up','UP'),('glass_down','DOWN'),('glass_unread','?')]:
        section('Carrier · '+label,state,label=='?')
        a=trim(p(0,-52,8),58,19,'teal' if label=='UP' else 'ink')
        etch(a,label,11)


def carriage():
    foot(O,33,23)
    box('Rack',Z*6,(59,32,12),'coal',3.2)
    for k in SIDES:
        a=X*k*20+Z*9-Y*16
        disc('Wheel',a,8,7,'copper',-Y,n=12)
        stud(a-Y*4,4,'gold',-Y)
        rod('Slide',X*k*24+Z*11,X*k*24+Z*45,3.7,'brass')
    panel('Frame recess',Z*28,(51,35,8),'teal',3)
    panel('Letter slot',Z*28+F*5,(42,24,3),'ink')
    etch(Z*28+F*7,'RX',9,'steel')
    panel('Gilt catch',Z*12+F*8,(56,6,6),'gold')
    section('Local receipt','received',False)
    letter(Z*28+F*9,38)


def chute():
    # The brass intake joins the return elbow in the set.
    turned('Flared intake',O,[(22,-23),(30,-13),(33,1),(37,11),(36,15),(31,15),(26,7)],'teal',F,20)
    arc('Rolled edge',F*14,35,3,'gold')
    disc('Throat',F*8,28,3,'night')
    panel('Gasket',F*14,(60,19,7),'copper',2.6)
    panel('Strip mouth',F*18,(52,11,4),'coal')
    etch(p(0,19,12),'NQ',10)
    for i in range(5):
        disc('Feed tooth',p(9*i-18,0,21),3,6,'brass',X,n=8)
    for k in SIDES:
        rod('Stay',p(k*31,0),p(k*35,0,-43),3,'iron')
        stud(p(k*29,0,18),2.7)


def punch_clock():
    for k in SIDES:
        panel('Guide stile',p(k*27,-7),(6,79,11),'iron',2)
        rod('Hook',p(k*23,27,-2),p(k*23,58,-4),2,'brass')
    a=facing(O,31,25,'vellum')
    for i in range(12):
        v=rim(i*tau/12,1)
        rod('Tick',a+17*v,a+22*v,1.3,'elm')
    panel('Time window',p(0,-36),(58,21,13),'teal',2)
    rivets(p(0,-36,7),(-24,24),(0,))
    for name,mark,t in [('fresh','NEW',pi*.25),('old','OLD',pi*.8),('unread','?',pi/2)]:
        section('Bench ticket · '+mark,name,mark=='?')
        rod('Hour hand',a+F*2,a+F*2+rim(t,17),2.8,'seal',end=1)
        stud(a+F*4,4,'ink')
        etch(p(0,-36,7),mark,10)


pieces = {
    1:(bench(851,104),stamp,'Hand press over an L1 slip. The three-terminal city impression requires a validated handover.'),
    2:(bench(960,75,165)+F*15,holder,'Split roller cradle, sixteen punch wells and a two-octet strip at the notebook lens.'),
    3:(wall(977,189,47),loupe,'Pivoted loupe above the 51 cell. Its rim is parked against the right feed spindle.'),
    4:(bench(346,91),clip,'Folded bale over the E02 loan tag at the meter. No loan tag on permanent repairs.'),
    5:(deck(124,442),turnstile,'Three reversible arms on the west deck beside the return elbow, marked for R12.'),
    6:(wall(600,91,155),sign,'Winged Customs lintel hung on two short braces above the carrier stand.'),
    7:(wall(600,201,32),lantern,'Split cage and glass arc on the existing signal axle. Read LINK and the observed carrier separately.'),
    8:(bench(489,123),carriage,'Slotted trolley at the receiver stand. A complete reception on the current bench seats the letter.'),
    9:(wall(86,316,-72),chute,'Gilt intake with five feed teeth, sleeved over the existing copper return.'),
    10:(wall(118,161,108),punch_clock,'Punch clock above the meter. The age flag dates this bench ticket. Only a new local observation clears OLD.'),
}


# Foundry. Each of the four smaller fixtures seats in the sprung field
# tray. The receiving ledger and the discarded slip follow the transcript,
# independently of seating the 40-octet packet under the press.
def fcs_press():
    panel('Ram body',p(-7,1),(65,26,21),'iron',4)
    for k in SIDES:
        a=p(k*19-8,4)
        rod('Guide',a-U*12,a+U*23,4,'brass')
        disc('Guide collar',a+U*14,7,5,'gold',U)
        snail(a+U*17,4.9,6,2)
    etch(trim(p(-7,1,11),53,18),'FCS',11)
    for i in range(4):
        q=p(10*i-22,-17,5)
        panel('Check punch',q,(8,11,13),'copper',1.5)
        panel('Hard tip',q-U*5,(8,4,14),'gold')
    beam('Offset arm',p(20,0,-3),p(35,15,-4),7,9,'teal')
    stud(p(19,0,12),3)
    disc('Wooden grip',p(36,16,2),6,18,'seal')


def shears():
    foot(O,27,16)
    box('Service block',Z*5,(48,30,10),'teal',2)
    q=Z*45
    beam('Tool cleat',Z*8,q-F*7,8,10,'brass')
    for k in SIDES:
        a=q+F*k*2
        b=a+p(k*16,-23)
        rod('Shank',a,b,3,'copper')
        arc('Bow',b-U*9,10,3,'gold')
        tip=a+p(-k*26,47)
        heel=a+p(-k*7,0)
        mesh('Ground blade',a,[O,tip-a,heel-a,p(3*k,-4),p(-10*k,15,4),p(-10*k,15,-4)],
             [(0,1,4),(1,2,4),(2,3,4),(3,0,4),(1,0,5),(2,1,5),(3,2,5),(0,3,5)],'steel')
        rod('Cutting edge',heel,tip,1,'ivory')
    disc('Pivot',q+F*5,7,7,'ink',n=10)
    stud(q+F*9,4.5)


def trays():
    panel('Removable case',O,(155,49,13),'iron',3)
    panel('Felt bed',F*6,(149,45,6),'ink',2)
    for k in SIDES:
        panel('Guiding rail',p(0,k*23,11),(158,4,6),'gold')
        panel('End shoe',p(k*75,0,11),(7,49,9),'copper',1.7)
        rivets(p(k*75,0,16),(0,),(-17,17),2)
        rod('Press runner',p(k*69,0),p(k*69,0,-30),4,'iron')
    for x,width in ((-62,19),(-39,19),(-18,14),(8,30),(37,19),(60,19)):
        panel('Field pocket',p(x,0,10),(width,40,5),'teal',1.3)
        for k in SIDES:
            panel('Slideway',p(x+k*(width-2)*.5,0,13),(1.5,39,5),'brass',.6)
    for x,mark,count in ((37,'P','6'),(60,'F','4')):
        panel('Mounted type',p(x,0,14),(17,35,7),'elm' if x==37 else 'copper')
        panel('Inset',p(x,9,18),(15,14,2),'gold')
        etch(p(x,9,19.5),mark,9,'ink',stroke=.18)
        etch(p(x,-7,18),count,11)


def forme():
    panel('Die stock',O,(17,36,8),'brass',1.4)
    panel('Padded grip',p(0,-8,4),(16,16,3),'ink')
    # Six keyed pieces sit edge-on behind the address slug.
    for j in range(6):
        panel('Sort',p((j-2.5)*2.5,8,4.7),(1.9,15,3),'gold',.46)
    etch(p(0,8,6.6),'D',9,'night',stroke=.18)
    etch(p(0,-8,6),'6',11)
    for k in SIDES:
        stud(p(7*k,0,6),.95,'steel')


def spindle():
    panel('Tailstock',O,(17,37,7),'coal',1.7)
    for k in SIDES:
        q=p(0,k*15,5)
        disc('Roller',q,4,15,'brass',X,12)
        for j in SIDES:
            panel('Bearing',q+X*7*j,(3,9,8),'copper')
            stud(q+X*7*j+F*4)
    panel('Address ribbon',F*8,(13,29,2),'teal',.8)
    etch(p(0,8,9.4),'S',9)
    etch(p(0,-7,9.4),'6',11)


def type_wheel():
    panel('Detent case',O,(13,37,10),'copper',1.6)
    disc('Protocol barrel',p(0,4,5),6.8,28,'gold',U,12)
    for j in (-10,2,16):
        disc('Keeper ring',p(0,j,5),7.5,2,'brass',U,12)
    panel('Viewing slit',p(0,0,13),(13,34,3),'ink',.8)
    etch(p(0,12,15),'08',5,'ivory',wide=.61,stroke=.18)
    etch(p(0,5,15),'00',5,'ivory',wide=.61,stroke=.18)
    etch(p(0,-8,15),'2',10,'amber')


def cradle():
    panel('Spring seat',O,(28,39,9),'teal',1.7)
    for k in SIDES:
        q=X*k*12
        rod('Stay',q-U*17,q+U*18,2.5,'brass')
        for j in SIDES:
            panel('Claw',q+p(0,j*16,6),(6,6,10),'gold',1.2)
            stud(q+p(0,j*16,11),1.6,'ink')
    panel('Packet jacket',p(0,-6,6),(24,18,5),'ink')
    etch(p(0,-7,9),'40',10,wide=.71)
    panel('Empty strip slot',p(0,9,6),(22,7,3),'night')
    section('Loaded IPv4 packet','loaded',True)
    panel('Two-octet tab',p(0,9,8),(25,14,3),'vellum')
    etch(p(0,9,10),'NQ',8,'ink',stroke=.2)


def caliper():
    panel('Sliding rule',O,(170,15,6),'brass',1.3)
    panel('Ivory scale',F*3,(160,12,2),'vellum',.8)
    for i in range(33):
        rod('Division',p((i-16)*4.75,5,4.5),p((i-16)*4.75,0 if i%4 else -5,4.5),.81,'ink',6)
    for k in SIDES:
        q=p(k*79,0,5)
        panel('Jaw',q+U*10,(10,37,8),'steel',1.7)
        plate('Inner knife',q+p(-k*8,23),[(-5,-4),(5,-4),(0,6)],5,'gold')
        stud(q+F*4.5,2.5,'coal')
    etch(trim(p(0,0,6),55,16),'64',11)
    disc('Thumb lock',p(20,0,12),4,5,'copper')


def overlay():
    # The last padding cell, shown only for the current received frame.
    panel('Pad reader',O,(81,27,12),'teal',2)
    etch(p(-16,5,7),'PAD',8)
    etch(p(-16,-5,7),'END',8)
    panel('Aperture',p(21,0,6),(36,22,4),'coal')
    for k in SIDES:
        beam('Track',p(k*30,14),p(k*33,26,-5),4,6,'brass')
        stud(p(k*29,12,5))
    for key,mark,metal in [('noFrame','--','steel'),('lastGood','00','glass'),('lastBad','01','amber')]:
        section('Last pad octet · '+mark,key,key=='noFrame')
        etch(p(21,0,9),mark,13,metal)


def basket():
    foot(O,50,30)
    for i in range(12):
        v=rim(i*tau/12,1,Y)
        beam('Bent stave',v*24+Z*5,v*39+Z*52,4,5,'iron',.9)
    disc('Solid base',Z*5,29,9,'ink',Z)
    for h,r in ((9,26),(25,32),(52,39)):
        arc('Hoop',Z*h,r,3,'brass',second=Y)
    arc('Lip',Z*54,39,1.6,'gold',second=Y)
    a=trim(Z*30-Y*36,55,19,'felt')
    etch(a,'DROP',10)
    section('Rejected frame','rejected',False)
    letter(Z*56,46)
    for k in SIDES:
        rod('Cancelled',Z*56+p(k*12,9,5),Z*56+p(-k*12,-9,5),2,'seal')


def snare():
    foot(O,39,29)
    for i in range(3):
        v=rim(i*tau/3,1,Y)
        rod('Foot',v*30,Z*27,3,'iron')
        disc('Ferrule',v*30+Z*2,5,4,'copper',Z)
    disc('Drum',Z*31,30,26,'teal',Z,n=20)
    for h in (19,42):
        disc('Hoop',Z*h,33,5,'gold',Z,20)
    for i in range(10):
        rod('Tension wire',rim(i*tau/10,31,Y)+Z*18,rim((i+.5)*tau/10,31,Y)+Z*42,1.7,'steel')
    disc('Skin',Z*45,29,2,'vellum',Z)
    for k in SIDES:
        a=Z*49+X*19*k
        rod('Stick',a-Y*28,a-X*28*k+Y*20+Z*6,2,'brass')
    q=trim(Z*31-Y*33,45,15)
    etch(q,'SYNC',8)


def bobbin():
    foot(O,26,23)
    box('Boot',Z*5,(45,36,10),'ink',3)
    rod('Stem',O,Z*68,6,'steel')
    for h in (17,52):
        disc('Cheek',Z*h,23,7,'brass',Z,n=16)
        arc('Cheek trim',Z*h,23,1.6,'gold',second=Y)
    disc('Fill coil',Z*34,17,31,'vellum',Z,n=16)
    for i in range(6):
        arc('Winding',Z*(22+i*5),17.5,1,'oak',second=Y)
    a=Z*37-Y*18
    panel('Unrolled fill',a+X*7,(41,17,3),'vellum')
    etch(a+X*7+F*2,'PAD 6',7.8,'ink',wide=.61,stroke=.17)
    disc('Nut',Z*61,8,6,'copper',Z,n=6)


def gantry():
    for k in SIDES:
        q=p(k*106,-22)
        wire('Arched trestle',[q,p(k*86,13),p(k*51,24),p(k*11,26)],[7,6,6,8],'teal',9)
        wire('Edge',[q+F*6,p(k*86,14,6),p(k*52,25,6),p(k*11,27,6)],1.8,'gold')
        disc('Stay socket',q,10,19,'brass',n=12)
        stud(q+F*11,5,'steel')
        rod('Diagonal',p(k*45,23),p(k*12,0),3,'brass')
    panel('Lift block',U*25,(38,17,14),'iron',3)
    a=facing(O,24,18,'ink')
    etch(a,'RX',12,'glass')
    arc('Glint',a+F*1.2,14,1,'ivory',pi*.25,pi*.72,steps=10)


def comparator():
    panel('Comparator cabinet',O,(193,70,10),'coal',4)
    panel('Gilt rim',F*6,(188,66,6),'brass',2)
    panel('Panel',F*10,(184,62,4),'ink',1.6)
    for k in SIDES:
        disc('Setting wheel',p(k*92,0,6),7,38,'copper',U,n=10)
        for j in SIDES:
            stud(p(k*86,j*24,12))
        etch(p(40*k,17,13),'GIVEN' if k<0 else 'CALC',9,'gold')
    panel('Centre mullion',F*13,(2,53,2),'brass',.6)
    for k in SIDES:
        q=X*(43*k)
        beam('Folding strut',q+p(18*k,-27,-2),q+p(18*k,-56,-86),7,8,'brass',1.2)
        disc('Strut pin',q+p(18*k,-30,-2),6,8,'steel')
        panel('Window rim',q+p(0,-9,13),(66,33,2),'teal',.8)
        panel('Smoked glass',q+p(0,-9,14),(60,30,2),'night',.8)
        for j in SIDES:
            stud(q+p(j*32,17,12),1.9,'steel')
    for key,left,right in [('noFrame','--','--'),('lastGood','F2A25E6B','F2A25E6B'),('lastBad','F2A25E6B','6492591C')]:
        section('Received and calculated · '+key,key,key=='noFrame')
        for k,code in [(-1,left),(1,right)]:
            for j in range(2):
                row=code if len(code)==2 else code[j*4:j*4+4]
                etch(p(43*k,-1-j*16,16),row,11,'amber' if k>0 and key=='lastBad' else 'ivory')


def rollers():
    for k in SIDES:
        q=p(k*55,0)
        for i in range(6):
            a=q+rim(i*pi/3,16)
            b=q+rim(i*pi/3,28)
            rod('Drive pin',a,b,4,'brass')
        disc('Roller housing',q,26,20,'iron')
        arc('Trim ring',q+F*10,22,2,'gold')
        disc('Turquoise hub',q+F*11,15,4,'teal',n=8)
        stud(q+F*14,6)
        beam('Gate arm',q+p(-k*14,-8,1),p(0,-15,1),7,8,'copper',1)
    panel('Tray',p(0,-13,10),(50,15,12),'ink',2)
    panel('Outlet',p(0,-13,17),(44,4,2),'coal')
    section('Forwarded to receipt desk','forwarded',False)
    letter(p(0,2,18),40)


field=bench(240,88,140)+F*25
pieces.update({
    11:(wall(304,212,44),fcs_press,'Four punches in a sprung closing jaw at the last type column.'),
    12:(bench(1084,101),shears,'Crossing shear blades and hinged brass bows beside the bound ledger.'),
    13:(field,trays,'Remove the sprung travelling tray as a unit. P and F mark the last two pockets, padding and FCS.'),
    14:(field+p(-62,0,15),forme,'Six keyed address sorts feed the D face in the first pocket.'),
    15:(field+p(-39,0,15),spindle,'A second six-octet address enters on the S ribbon between bronze rollers.'),
    16:(field+p(-18,0,15),type_wheel,'Barrel with a two-octet aperture set to the IPv4 EtherType 08 00.'),
    17:(field+p(8,0,15),cradle,'Four-claw 40-octet packet holder. The NQ tab appears when the strip is seated.'),
    18:(wall(240,300,45),caliper,'Rule from the first address to the FCS, with the complete untagged specimen span of 64 octets.'),
    19:(wall(304,322,29),overlay,'Travel stop below the press shows the last padding octet of the latest current specimen.'),
    20:(deck(1097,455),basket,'Open drop basket. The first rejected frame on this bench leaves a cancelled letter.'),
    21:(deck(358,471),snare,'Separate sync beat on a tripod snare beyond the ends of the measuring rule.'),
    22:(bench(485,109),bobbin,'Loose fill reel at the Tailor’s side with a six-octet label.'),
    23:(wall(600,108,91),gantry,'Swept receiver trestle with a raised magnifying lens spanning both wheels.'),
    24:(wall(960,118,24),comparator,'Two banks show supplied and calculated FCS in capture order. Unobserved values stay covered.'),
    25:(wall(600,213,29),rollers,'Two removable fluted roller hubs. An accepted frame with a receipt-desk egress seats in the tray.'),
})


# Exchange. The live bell apparatus sits to the west. The brass mirror
# has its own B row, clock and stop at the east end of the same bench.
def address_die():
    # Six interchangeable octet faces on a transverse printing drum.
    # The front 00 slug belongs to A and B. A rim emphasises the two
    # least significant bits on every face irrespective of orientation.
    r=22
    verts=[X*k*23+rim_yz for k in SIDES for rim_yz in
           (r*(cos((i+.5)*tau/6)*F+sin((i+.5)*tau/6)*U) for i in range(6))]
    faces=[(i,i+6,(i+1)%6+6,(i+1)%6) for i in range(6)]
    faces += [tuple(range(6)),tuple(reversed(range(6,12)))]
    mesh('Hexagonal die',O,verts,faces,'brass',1.6)
    for k in SIDES:
        disc('End cap',X*k*23,20,4,'iron',X,6)
        disc('Keyed socket',X*k*26,9,5,'gold',X,8)
        disc('Bore',X*k*29,5,2,'ink',X,6)
        # Spring-held sight guards stay on the axle. A clear opening
        # singles out the working impression from the adjacent slugs.
        q=p(0,k*17.5,23)
        panel('Sight guard',q,(50,13,6),'brass',2)
        panel('Blackened bevel',q+F*3,(44,10,3),'ink',1.1)
        for j in SIDES:
            stud(q+p(j*18,0,5),1.5)
            beam('Bearing stay',q+X*j*23,p(26*j,0,1),4.5,4.5,'copper',.7)
        if k==1:
            etch(q+F*5,'MAC',6.4)
        else:
            for j in (-1,0,1):
                panel('Thumb grip',q+p(0,2.7*j,5),(26,1,1),'steel',.3)
    for i,value in enumerate((0,1,2,3,6,255)):
        t=i*tau/6
        normal=cos(t)*F+sin(t)*U
        above=-sin(t)*F+cos(t)*U
        q=normal*19.5
        tile=box('Vitreous slug',q,(42,19,2.2),'ink' if i%2==0 else 'teal',.6)
        tile.rotation_euler.x=-t+pi/2-29*pi/180
        etch(q+normal*1.4+above*3,format(value,'02X'),9,'ivory',above,stroke=.17)
        for j,v in enumerate(format(value,'08b')):
            centre=q+above*(-5)+normal*1.4+X*(j-3.5)*4.65
            disc('Bit well',centre,1.88,1.3,'gold' if j>=6 else 'steel',normal,8)
            disc('Bit '+v,centre+normal,1.14,1.2,'amber' if v=='1' else 'night',normal,8)


def clock():
    for k in SIDES:
        rod('Support tie',p(k*31,0),p(k*37,1,-48),4,'steel')
        disc('Lock',p(k*42,0),9,10,'iron',n=8)
    a=facing(O,44,37,'ink')
    for i in range(10):
        v=rim(pi/2-i*tau/10,1)
        rod('Division',a+27*v,a+33*v,1.55,'gold')
    etch(a+p(0,-13,1),'10',10,'glass')
    etch(trim(p(0,-43,6),69,15),'MIRROR',8.2)
    stud(a+F*3,5)
    for i in range(10):
        section('Virtual tick '+str(i),'tick'+str(i),i==0)
        v=rim(pi/2-i*tau/10,1)
        rod('Elapsed ticks',a+F*2,a+F*2+33*v,3,'ivory',end=.8)
        disc('Tick',a+F*3+33*v,3,2,'amber',n=8)


def register():
    panel('Sliding rail',O,(132,31,10),'iron',2)
    for k in SIDES:
        rod('Brass runner',p(-60,14*k,4),p(60,14*k,4),2,'gold')
        panel('End stop',p(61*k,0,6),(9,34,14),'copper',1.6)
        rivets(p(61*k,0,14),(0,),(-10,10))
    etch(p(-35,0,6),'B 10',9)
    for x,port in [(4,2),(38,6)]:
        panel('Row slot',p(x,0,5),(30,24,4),'ink')
        etch(p(x,0,8),'P'+str(port),9,'steel')
    for x,port in [(4,2),(38,6)]:
        section('B on VLAN 10 · p'+str(port),'row'+str(port),False)
        q=p(x,0,11)
        panel('Moveable row',q,(32,29,4),'gold')
        etch(q+F*2.5,'P'+str(port),10,'night',stroke=.19)
        stud(q+X*13+F*3,2,'seal')


def bell():
    # Both existing chimes drive one ingress annunciator.
    for k,label in [(-1,'A'),(1,'B')]:
        q=X*k*36
        wire('Yoke',[q-U*10,q+U*12,p(k*25,20),p(k*6,20)],3,'gold')
        disc('Cap',q-U*12,7,8,'teal',U)
        a=trim(q-U*38,23,19)
        etch(a,label,11)
    turned('Bell skirt',O,[(15,-9),(19,-7),(14,-3),(10,11),(4,16)],'brass',U)
    disc('Rim',-U*8,20,3,'gold',U,n=16)
    disc('Clapper',-U*13,5,8,'iron',U)
    panel('Tongue',p(0,-30,7),(27,20,7),'ink')
    for key,mark in [('in_0','A'),('in_1','B')]:
        section('Latest sender · '+mark,key,False)
        etch(p(0,-30,11),mark,12,'amber')


def ledger():
    foot(O,36,24)
    box('Elm foot',Z*4,(53,36,8),'elm',1.7)
    beam('Easel',Z*6,Z*53+Y*10,12,7,'brass',1.7)
    a=Z*32
    for k in SIDES:
        q=a+X*k*14
        panel('Binding',q,(30,46,9),'elm',1.6)
        panel('Open page',q+F*5,(26,43,4),'vellum')
        etch(q+p(0,12,7.5),'A' if k<0 else 'B',9,'night',stroke=.19)
        for j in range(3):
            panel('Rule',q+p(0,-j*7,7.3),(19,1,1),'oak',.3)
    rod('Stitched spine',a-U*22+F*6,a+U*22+F*6,2.5,'felt')
    for k,mark in [(-1,'A'),(1,'B')]:
        section('Live row '+mark,'learned'+mark,False)
        q=a+p(14*k,-7,9)
        panel('Location slip',q,(23,19,3),'ink')
        etch(q+F*2,'P1' if k<0 else 'P2',8)


def fan():
    a=-U*26
    for k in SIDES:
        rod('Suspension',p(28*k,15),p(k*28,83,-16),2,'brass')
    for i,(angle,port) in enumerate(zip((.8,.5,.2),(1,2,5))):
        b=a+rim(angle*pi,51)
        panel('Leaf',a.lerp(b,.53),(18,61,8),'teal' if i==1 else 'iron',3,(angle-.5)*pi)
        rod('Rib',a+F*5,b+F*5,1.5,'gold')
        disc('Medallion',b,15,12,'brass',n=14)
        disc('Window',b+F*6,12,4,'ink')
        etch(b+F*9,str(port),11,'steel')
    q=facing(a+F*7,17,13)
    etch(q,'OUT',8)
    for angle,port in zip((.8,.5,.2),(1,2,5)):
        section('Live copy · p'+str(port),'out_'+str(port-1),False)
        b=a+rim(angle*pi,51)+F*11
        disc('Copy lamp',b,12,3,'amber')
        etch(b+F*2,str(port),12,'night',stroke=.18)


def stop():
    panel('Buffer',O,(54,60,7),'coal',3)
    for k in SIDES:
        q=p(k*21,0,5)
        rod('Brake slide',q-U*31,q+U*46,3,'gold')
        panel('Buffer clamp',q-U*24,(12,14,9),'teal')
        stud(q-U*24+F*5)
    etch(p(0,10,5),'SAME',8)
    panel('Pad',p(0,-11,4),(38,13,3),'iron')
    for i in range(4):
        panel('Brake pad',p((i-1.5)*9,-11,6),(4,12,2),'steel',.4,-.5)
    section('Known on its own ingress','samePort',False)
    q=p(0,0,13)
    disc('Filter',q,26,7,'seal',n=8)
    etch(q+F*4,'STOP',9)


def trolley():
    foot(O,51,29)
    box('Chassis',Z*14,(85,39,12),'teal',3)
    for k in SIDES:
        for j in SIDES:
            q=V((30*k,17*j,11))
            disc('Tyre',q,11,9,'ink',Y,n=12)
            disc('Wheel',q+Y*5*j,8,4,'brass',Y,n=12)
            stud(q+Y*7*j,4,'gold',Y*j)
    wire('Back handle',[p(30,20),p(42,54),p(45,59),p(58,59)],4,'brass')
    rod('Wooden grip',p(44,59),p(58,59),5,'elm')
    box('Station cabinet',Z*36,(62,35,34),'iron',3)
    a=trim(Z*36-Y*20,57,23)
    etch(a,'B',12)
    for k in SIDES:
        disc('Castor',p(k*14,0)+a,4,4,'copper',n=8)
        stud(a+p(k*14,0,3),2)
    section('B has been wheeled to p6','relocated',False)
    etch(trim(Z*66,51,18,'teal'),'P6',11,'ivory')


def screw():
    foot(O,18,15)
    box('Clamp foot',Z*4,(31,23,8),'teal',2)
    rod('Thread',Z*6,Z*40,5,'steel')
    snail(Z*7,6,26,6)
    q=Z*40
    for k in SIDES:
        wire('Thumb wing',[q,q+p(k*12,1),q+p(k*19,9)],4,'gold')
    disc('Square nut',q,9,12,'iron',n=6)
    panel('Slot',q+F*6,(11,3,2),'brass',.6,.61)
    section('Static row in mirror','pinned',False)
    etch(trim(p(0,14,18),50,16),'FIXED',8,'gold')


def drawer():
    for k,mark in [(-1,'10'),(1,'20')]:
        q=X*k*30
        panel('Drawer',q,(59,32,14),'elm',2)
        panel('Veneer',q+F*7,(54,26,4),'teal')
        for j in SIDES:
            stud(q+p(j*20,0,9))
        etch(q+p(0,4,10),mark,11)
        rod('Pull',q+p(-14,-8,12),q+p(14,-8,12),2,'gold')
    section('Independent B row in VLAN 20','otherB',False)
    etch(trim(p(30,-13,17),33,16),'P3',8)


def sort_block():
    panel('Die bed',O,(112,27,18),'ink',2.2)
    for k,label in [(-1,'I'),(1,'G')]:
        q=p(k*39,0,12)
        panel('Reversible sort',q,(25,22,9),'gold' if k==1 else 'vellum')
        etch(q+F*5,label,10,'night',stroke=.2)
        stud(q+X*k*10+F*5,1.4,'copper')
    etch(F*10,'SORT',10)
    rod('Flip axle',p(-52,-14,2),p(52,-14,2),2.3,'brass')


def stencil():
    panel('Octet stencil',O,(53,39,9),'teal',2)
    panel('Backing',F*5,(50,36,3),'ink')
    etch(p(0,8,7),'I-G',9)
    for i in range(8):
        q=p((i-3.5)*5.7,-6,7)
        panel('Window',q,(4,9,3),'steel' if i<7 else 'amber',.5)
        panel('Well',q+F*2,(2.2,6,1.4),'night',.4)
    plate('Low bit',p(20,-14,8),[(-3,-2),(3,-2),(0,3)],3,'gold')
    for k in SIDES:
        stud(p(k*20,9,7))


def comb():
    panel('Six-octet rack',O,(117,27,11),'iron',2)
    rod('Back',p(-58,12,7),p(58,12,7),3,'brass')
    for j in range(6):
        q=p((j-2.5)*18,-2,8)
        panel('Paired tines',q,(15,22,5),'ink',1)
        etch(q+F*3,'FF',7,wide=.59)
        for k in SIDES:
            rod('Tooth',q+p(k*4,-11),q+p(k*4,-16),1.5,'gold')
    section('Broadcast on the mirror','broadcast',False)
    panel('Catch',p(0,-15,9),(107,3,3),'amber')


def mirror():
    q=facing(O,26,20,'teal')
    arc('Silvering',q+F,16,1.3,'glass',.48*pi,.84*pi)
    arc('Return arc',q+F,17,1.7,'ivory',1.31*pi,1.66*pi)
    for k in SIDES:
        stud(p(k*25,0,7),4,'gold')
        beam('Fork',p(k*26,0),p(k*20,-30),6,8,'copper')
    panel('Clamping jaw',p(0,-31),(52,8,11),'iron',1.6)
    wire('Tail',[p(0,-31),p(0,-46),p(-13,-53,-6),p(-13,-61,-18)],3,'brass')
    etch(q,'IN',10)
    section('An ingress at the mirror','mirrored',False)
    stud(p(0,-31,8),4,'glass')


def shuttle():
    panel('Bookmark track',O,(103,14,9),'elm',2)
    rod('Slider',p(-48,0,6),p(48,0,6),2.5,'gold')
    for k in SIDES:
        q=p(k*41,0,8)
        plate('Page tab',q,[(-10,-14),(0,-8),(10,-14),(10,12),(-10,12)],5,'felt')
        etch(q+F*3,'1' if k<0 else '2',9)
        stud(q+p(0,10,3))
    for mark,x in [('before',-20),('after',20)]:
        section('Record '+mark,mark,False)
        panel('Shuttle',p(x,0,9),(14,18,7),'teal',2)
        stud(p(x,0,13),4,'amber')


def ramp():
    foot(O,57,26)
    for k in SIDES:
        a=V((-39,k*15,11))
        b=V((37,k*15,45))
        beam('Curved slide',a,b,7,8,'brass',1.3)
        beam('Leg',b-X*10,b-X*10-Z*43,8,8,'iron',1.2)
    for j in range(8):
        q=V((-36+j*10,0,13+j*4.48))
        disc('Return roller',q,5.3,32,'teal' if j%2 else 'steel',Y,10)
        stud(q-Y*17,2,'gold',-Y)
    etch(trim(p(12,13,48),47,17),'P2',10)
    section('B answers A','answer',False)
    letter(p(2,52,26),36)


envelope=bench(600,109,146)
pieces.update({
    26:(envelope+p(-47,0,45),address_die,'Removable six-face address die. Every face emphasizes the two rightmost bits. Front 00 belongs to both live stations.'),
    27:(wall(855,244,39),clock,'Ten-division dial on the existing clock. Its single index shows the mirror tick modulo ten, with no index before a step.'),
    28:(wall(852,314,41),register,'Sliding register on the mirror. The B row in VLAN 10 can sit at p2 or p6, or be absent.'),
    29:(wall(361,222,66),bell,'Ingress bell hung between the original two plungers. Its tongue shows the latest live source.'),
    30:(bench(248,119,80),ledger,'Bound source book near the Bellringer. Only actual learned live rows carry port slips.'),
    31:(wall(149,177,104),fan,'Three copy lamps in a fan at the bell end. Only the eligible live p1, p2 and p5 lamps open.'),
    32:(wall(1042,155,142),stop,'Slide brake beside the mirror. Stop plaque only on the same-ingress event.'),
    33:(deck(992,474),trolley,'Moving station outside the clock. B travels before the p6 source can update the row.'),
    34:(bench(953,127,80),screw,'Wing-headed clamp for a static mirror row at the clock.'),
    35:(wall(276,354,43),drawer,'Two independently labelled drawers. VLAN 20 keeps B at p3 during the move.'),
    36:(wall(467,343,48),sort_block,'Reversible individual and group sorts on the edge of the practice bench.'),
    37:(envelope+p(46,0,26),stencil,'The aperture and triangle identify the low bit of the first octet.'),
    38:(wall(695,349,48),comb,'Six pairs of F teeth. The amber latch seats on a broadcast in the mirror.'),
    39:(wall(1097,234,28),mirror,'Clamped observation mirror. Ingress light reads only a mirror receive.'),
    40:(wall(606,314,41),shuttle,'Two bookmark tabs beside the Moth track the first two records of the station move. Rewind also backs up the cursor.'),
    41:(deck(225,475),ramp,'Roller ramp for replies from B at the live bells. No letter on the initial flood.'),
})
