# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The three locks. Engraved, reusable fittings for the last city workshops.

Drawing coordinates refer to the 1200 × 540 rail survey. Each maker builds
one object at a local origin. Conditional collections name actual readings
on the instrument. No model is a source of evidence.
"""
from math import pi, sin, cos, tau
from metalwork import (
    X, Y, Z, U, F, O, V, SIDES, arc, beam, box, bud, deck, disc, etch, foot,
    glyphs, mesh, p, panel, plate, rim, rod, section, stud, trim, turned, wall, wheel, wire,
)

pieces = {}


def at(number, centre, drawing):
    def mount(make):
        pieces[number] = (centre, make, drawing)
        return make
    return mount


def shutter(name, title, shown=False):
    section('70 · '+title, name, shown)


def chip(a, word, height=11, mat='ivory'):
    etch(a,word,height,mat,wide=.71,stroke=.153,tracking=.29)


def bevel_rim(a, r, deep, material='teal'):
    turned('Axle casing',a,[(r-2,-deep),(r,-deep+2),(r,-2),(r-1,0)],'coal',F,24)
    arc('Drawn fillet',a,r-1,1.7,'brass',steps=32)
    disc('Porcelain inset',a,r-3,3,material,n=28)
    for side in SIDES:
        stud(a+p(side*(r-1),0,1),1.7,'gold')
    return a+F*2


def check(a, r, colour='lamp'):
    wire('Receipt tick',[a+p(-r,.06*r),a+p(-.31*r,-.71*r),a+p(r,.76*r)],r*.23,colour)


def cross(a, r, colour='amber'):
    for s in SIDES:
        rod('Saltire',a+p(-r,r*s),a+p(r,-r*s),r*.23,colour)


def envelope(a, w, impact=True):
    panel('Folded paper',a,(w,w*.61,3),'vellum',1)
    for side in SIDES:
        rod('Corner seam',a+p(side*w*.455,w*.257,1.52),a+p(0,-w*.065,1.52),.85,'elm',6)
        rod('Lower fold',a+p(side*w*.455,-w*.26,1.52),a+p(side*w*.12,0,1.52),.64,'oak',6)
    if impact:
        disc('Wax drop',a+F*2,w*.119,2,'seal',n=11)
        stud(a+F*3,w*.060,'amber')


# C10 • A member's carrier, an eligible member, a carrying member, a
# frame at Quay and a stamped desk receipt have different mechanisms.

@at(120,wall(264,120,127),'Forged M1 bridle. Alternate links pass through a shackle. A split collar opens only on observed carrier loss.')
def member():
    rod('Ceiling pin',p(0,31,-6),p(0,58,-10),3,'steel')
    panel('Crosshead',p(0,31,-4),(38,8,12),'iron',1.8)
    for side in SIDES:
        stud(p(side*13,31,2),2)
    for i in range(5):
        r=6
        angle=.92 if i%2 else -.31
        u=X*cos(angle)+F*sin(angle)
        a=p(0,23-11*i,4)
        pts=[a+r*u*cos(tau*j/16)+10*U*sin(tau*j/16) for j in range(17)]
        wire('Interlocking oval',pts,2.4,'gold' if i%2==0 else 'copper',8)
    panel('Split drawbar',p(0,-29,3),(15,8,10),'coal')
    chip(trim(p(0,-7,16),42,21),'M1',12)
    shutter('m1_up','Joined collar',True)
    disc('Closed coupling',p(0,-30,7),7,4,'glass',n=12)
    stud(p(0,-30,9),3,'lamp')
    shutter('m1_down','Broken coupling')
    cross(p(0,-30,10),6)


@at(121,wall(600,154,46),'Po7 minimum escapement. One or two stops project above the common winding gauge. The main hand remains free.')
def gauge():
    for side in SIDES:
        q=p(side*50,-1)
        wire('Gauge stirrup',[q+F*7,q+p(side*17,-7),q+p(side*26,-18,-4),q+p(side*30,-29,-13)],4,'brass')
        disc('Flange lug',q+p(side*23,-17),7,7,'iron',n=10)
        stud(q+p(side*23,-17,4),3)
    face=trim(O,97,27)
    chip(face-X*12,'MIN',14,'vellum')
    panel('Counter pocket',face+X*21,(25,23,3),'night',1.2)
    for key,word,c in [('unread','?','vellum'),('minOne','1','glass'),('minTwo','2','lamp')]:
        shutter(key,'Minimum '+word,key=='unread')
        chip(face+p(21,0,1.7),word,15,c)
        if word!='?':
            for k in range(int(word)):
                panel('Upstanding stop',p(17+8*k,17,0),(4,10,6),'gold')


@at(122,deck(1134,347),'Optical handoff case. The Prism Vault paper appears only for an actual optical measurement. Latches and cable spool stay on the ferry.')
def case():
    foot(O,40,21)
    for side in SIDES:
        box('Foot',V((side*22,0,2)),(13,22,4),'coal')
    box('Ribbed transit box',Z*15,(54,31,25),'patina',3)
    box('Open lid',p(0,37,-14),(54,7,36),'ink',3)
    for x in (-21,21):
        box('Leather strap',V((x,0,15)),(6,33,26),'brass',1.1)
        box('Fold clasp',V((x,-18,19)),(8,6,9),'gold')
        rod('Hinge',V((x-5,12,28)),V((x+5,12,28)),3,'copper')
    arc('Fibre coil',p(-10,36,1),11,2.6,'amber',steps=21)
    rod('Loose end',p(1,36,2),p(12,44,2),1.5,'glass')
    chip(trim(p(-3,7,21),42,16),'R06',9)
    shutter('opticalSlip','Return reading')
    panel('Measurement tab',p(15,37,8),(17,28,4),'vellum',1,.14)
    for k in range(3):
        panel('Written line',p(15,30+k*6,11),(11,1.8,1),'elm',0)


@at(123,wall(287,241,65),'M1 coupling ratchet. The pawl seats for an eligible member, including when the minimum later keeps Po7 down.')
def ratchet():
    panel('Bearing post',p(6,0,-9),(14,69,18),'iron',2)
    wheel(O,28,12)
    for s in SIDES:
        stud(p(6,31*s,1),2)
    disc('Pawl pin',p(14,27,4),6,7,'copper',n=10)
    stud(p(14,27,9),3)
    for key,angle in [('coupled',-.43),('released',.72)]:
        shutter(key,'Pawl '+key,key=='coupled')
        pivot=p(14,27,5)
        beam('Taper lock',pivot,pivot-21*X+U*(angle*20),5,6,'gold')
        disc('Catch',pivot-21*X+U*(angle*20),4,9,'glass' if key=='coupled' else 'silk',n=10)


@at(124,wall(794,106,54),'Quay partner dial. A rotating word drum under the cut glass shows the configured Quay mode after inspection.')
def partner():
    for side in SIDES:
        rod('Arch hanger',p(side*45,29,-8),p(side*45,50,-8),2.3,'brass')
        stem=p(side*45,0,-4)
        wire('Goose neck',[stem,stem+p(side*6,11),stem+p(side*6,19),stem+p(0,30,-8)],3,'gold')
        stud(stem+p(0,30),3)
    bevel_rim(O,35,21,'ink')
    arc('Cut glass',F*3,28,1.6,'glass',pi*.19,pi*.81,steps=15)
    base=trim(p(0,-5,6),113,37)
    chip(base+p(0,8),'QUAY',11,'vellum')
    for key,text in [('covered','?'),('quayActive','ACTIVE'),('quayPassive','PASSIVE')]:
        shutter(key,'Quay '+text,key=='covered')
        chip(base+p(0,-8),text,11.8)
        if key!='covered':
            t=.72 if key=='quayActive' else pi-.72
            beam('Mode hand',p(0,14,9),p(0,14,9)+rim(t,18),3,4,'amber')


@at(125,wall(407,108,46),'Dock mode telegraph with turned posts, an overhead swinging arm and one line of type. A passive end can still answer.')
def telegraph():
    for side in SIDES:
        rod('Anchor pin',p(side*53,19,-4),p(side*53,49,-4),2.4,'brass')
        base=p(53*side,-20)
        turned('Fluted post',base,[(5,0),(6,4),(4,7),(3,39),(6,41),(5,48)],'brass',U,10)
        stud(base+U*48,3,'gold',U)
    panel('Bridge rail',p(0,19),(111,6,10),'teal')
    panel('Signal drum',p(0,-3),(102,37,11),'brass',2)
    panel('Drum face',p(0,-3,6),(96,33,4),'ink',1.4)
    chip(p(0,5,8.3),'DOCK',11,'vellum')
    stud(p(0,20,6),5)
    for key,text in [('covered','?'),('dockActive','ACTIVE'),('dockPassive','PASSIVE')]:
        shutter(key,'Dock '+text,key=='covered')
        chip(p(0,-11,8.3),text,12)
        if key!='covered':
            step=1 if key=='dockActive' else -1
            beam('Telegraph blade',p(0,20,5),p(step*35,31,5),5,4,'silk')
            stud(p(step*35,31,7),3,'lamp')


@at(126,wall(888,246,51),'M2 gangway brake. A red handle drops when the second copper member loses carrier. The data plate can separately read OFF.')
def brake():
    plate('Brake shoe',O,[(-10,-19),(10,-19),(13,13),(3,30),(-3,30),(-13,13)],13,'iron',1.9)
    disc('Pivot boss',F*8,15,9,'copper')
    arc('Brake quadrant',F*3,29,3,'brass',-1.31,1.31,steps=18)
    for i in range(7):
        stud(rim(-1.26+i*.42,29)+F*5,1.6)
    for key,t in [('covered',0),('m2_up',1.08),('m2_down',-1.08)]:
        shutter(key,'Brake '+key,key=='covered')
        stem=F*14
        rod('Handle',stem,stem+rim(t,19),3,'steel')
        rod('Enamel grip',stem+rim(t,15),stem+rim(t,24),5.6,'silk',10,6)
        stud(stem,7)


@at(127,wall(946,118,116),'Distribution wheel for the marked F1 frame. Its scalloped index reads the chosen member or a dash if Dock sent no copy.')
def distributor():
    rod('Suspension',p(0,26,-9),p(0,65,-16),4,'brass')
    wheel(-12*F,39,10)
    a=bevel_rim(F*10,27,11,'night')
    chip(a+p(0,10),'F1',10.5,'amber')
    panel('Dividing bar',a,(36,1.6,1.5),'gold',.35)
    for key,text in [('pending','?'),('viaOne','M1'),('viaTwo','M2'),('noCopy','-')]:
        shutter(key,'F1 '+text,key=='pending')
        chip(a-p(0,10),text,12.5)


@at(128,wall(946,238,92),'Wire collecting basket. The two numbered admission flaps follow the data-member list, never the mere presence of carrier.')
def collector():
    panel('Wicker floor',p(0,-16),(48,9,19),'elm')
    panel('Basket shadow',p(0,0,-6),(50,20,9),'coal')
    for j in range(-3,4):
        rod('Basket rib',p(j*7,-16),p(j*9,14),1.85,'gold',6)
    for side in SIDES:
        rod('Sling',p(27*side,14),p(22*side,43,-8),2,'copper')
        stud(p(22*side,43,-8),3)
    for k in range(3):
        panel('Willow course',p(0,-13+k*6,2),(47+3*k,2.2,5),'oak',.6)
    panel('Hinged rim',p(0,13,0),(62,5,11),'copper')
    for j in (1,2):
        a=p(26*j-39,17,6)
        for ending in ['carries','idle']:
            shutter('m%d_'%j+ending,'M%d '%j+ending,ending=='carries')
            if ending=='carries':
                b=a+p(0,5)
                panel('Raised flap',b,(21,15,4),'teal')
                chip(b+F*2.5,'M'+str(j),8.8)
            else:
                panel('Closed gate',a-U*10,(21,6,4),'amber')


@at(129,wall(146,126,136),'Manifest tube. The collars connect the two rolled member slips with a single Po7 ticket.')
def tube():
    for side in SIDES:
        rod('Guide rail',p(side*26,-18,-6),p(side*26,62,-6),2,'brass')
        base=p(18*side,0,0)
        turned('Capsule',base,[(11,-31),(13,-24),(10,-19),(10,18),(14,21),(14,26),(10,29)],'teal',U,12)
        for k in SIDES:
            disc('End ring',base+k*U*21,14,4,'gold',U,14)
        disc('Document',base+U*30,9,9,'vellum',U,12)
        stud(base-U*30,4,'glass',-U)
    panel('Steel cinch',p(0,0,5),(68,22,10),'brass')
    chip(trim(p(0,0,10),57,21),'PO7',12)


@at(130,wall(1049,135,110),'Stitched sailcloth. Count arrivals at Quay after the send. The desk can still have zero receipts.')
def sail():
    rod('Yard',p(-53,29,-8),p(53,29,-8),4,'brass')
    for side in SIDES:
        wire('Guy',[p(30*side,30,-7),p(27*side,42,-15),p(23*side,70,-23)],1.9,'copper')
        panel('Yard end',p(47*side,29,-8),(9,12,11),'copper',1.65)
        stud(p(47*side,29,-2),3.2)
    points=[]
    faces=[]
    for row,y in enumerate([-29,-4,16,28]):
        for j in range(9):
            points.append(p((j-4)*11,y+abs(j-4)*.8,3*cos((j-4)*.8)-abs(y)*.22))
            if j and row:
                k=row*9+j
                faces.append((k-10,k-9,k,k-1))
    mesh('Billowed sail',O,points,faces,'vellum',smooth=True)
    for side in SIDES:
        wire('Vermilion binding',[points[row*9+(8 if side>0 else 0)] for row in range(4)],2.2,'silk')
    chip(p(0,10,5),'QUAY',12,'ink')
    for key,text in [('pending','?'),('atQuay','3'),('noLanding','0')]:
        shutter(key,'Quay count '+text,key=='pending')
        chip(p(0,-10,5),text,14,'ink')


@at(131,deck(982,489),'Three oak treads and a brass landing arrow mark the public gangway to the Hall.')
def step():
    foot(O,63,30)
    for j in range(3):
        q=V((0,10-j*13,4+j*5))
        box('Oak tread',q,(109,14,7),'elm' if j==0 else 'oak',1.4)
        box('Non-slip nosing',q+V((0,-6,3)),(112,3,3),'gold',.7)
    for side in SIDES:
        turned('Handrail standard',V((44*side,3,0)),[(6,0),(6,6),(4,10),(3,49),(6,54)],'brass',n=10)
        stud(V((44*side,3,54)),5,'gold',Z)
    plaque=p(0,35,24)
    plate('Arrow border',plaque,[(-49,0),(-25,-19),(-25,-12),(45,-12),(45,12),(-25,12),(-25,19)],7,'gold',1.2)
    plate('Enamel arrow',plaque+F*4,[(-45,0),(-27,-15),(-27,-10),(43,-10),(43,10),(-27,10),(-27,15)],2,'ink',.7)
    chip(plaque+p(6,0,5.3),'HALL',12)


# C11 • Only an admitted hearing brings a crew and a witness to the floor.
# The two tests, the chosen repair and the binding latch stay independent.

@at(132,wall(990,97,80),'Witness mirror. A hinged silver lunette on the witness arch opens to a prismatic copy of the letter while the hearing is active.')
def looking_glass():
    for side in SIDES:
        arm=p(side*37,-10,-4)
        wire('Mirror neck',[arm,arm+p(side*20,12),arm+p(side*31,13),arm+p(side*41,9),arm+p(side*47,-4)],3.7,'brass')
        wire('Tip curl',[arm+p(side*47,-4),arm+p(side*41,-8),arm+p(side*38,-2)],2.4,'gold')
        bud(arm+p(0,9),p(side*29,14),6,'patina')
        disc('Swivel',arm,8,12,'copper')
        stud(arm+F*6,4)
    panel('Yoke',p(0,22,-9),(24,28,10),'brass',3)
    disc('Yoke pin',p(0,30,-1),6,7,'gold',n=8)
    outline=[(47*cos(i*pi/6),25*sin(i*pi/6)) for i in range(12)]
    plate('Faceted bezel',O,outline,9,'gold',1.75)
    plate('Silvered backing',F*5,[(x*.92,y*.88) for x,y in outline],3,'patina',1)
    plate('Signal glass',F*7,[(x*.83,y*.8) for x,y in outline],2,'ink',.5)
    for s in SIDES:
        for j in range(2):
            x=s*(21+6*j)
            rod('Glass glint',p(x-4,-6,9),p(x+4,7,9),1.45,'glass')
    shutter('hearing','Witness admitted',True)
    envelope(p(0,0,10),31)
    shutter('vacant','No witness')
    panel('Closed shutter',p(0,0,9),(32,8,3),'steel')


@at(133,wall(216,236,62),'Admission docket. Three tabbed leaves carry the current commission, then give way to the Hall seal when the hearing closes.')
def admission():
    for i,(x,finish) in enumerate([(-4,'oak'),(2,'vellum'),(6,'teal')]):
        panel('Folded leaf',p(x,4-i*2,i*2),(48,49,3),finish,1,-.15+i*.09)
        panel('Index tab',p(i*13-12,28-i*2,i*2),(11,7,3),finish,.8)
    panel('Document edge',p(3,-1,6),(54,44,2),'vellum',.65)
    panel('Label ground',p(3,2,8),(60,20,2),'ink')
    rod('Binding',p(-26,-19,5),p(-26,23,5),2.7,'seal')
    for k in SIDES:
        disc('Punch',p(-24,k*15,8),2.1,2.2,'brass',n=8)
    for key,name in [('idle','?'),('works','SPAN'),('escort','COURIER'),('crown','E1'),('branch','E2'),('isolated','E3')]:
        shutter(key,'Current docket '+name,key=='works')
        if key=='escort':
            etch(p(3,2,9.2),name,10,'ivory',wide=.59,stroke=.14,tracking=.21)
        else:
            chip(p(3,2,9.2),name,11.4)
        if key!='idle':
            disc('Impression',p(18,-15,9),7,3,'seal',n=13)
            stud(p(18,-15,10.5),3,'gold')
            for d in (-1,1):
                panel('Ribbon',p(18+4*d,-23,8),(5,12,2),'silk',.8,d*.3)


@at(134,wall(855,230,74),'Closure lever. The long handle stays upright for either crew throughout the hearing and drops only for a signed verdict.')
def lever():
    panel('Lock plate',p(1,0,-10),(32,82,16),'coal',3)
    panel('Guide',p(1,0,-1),(22,73,6),'gold',2)
    panel('Iron gate',p(1,0,2),(9,62,6),'night',1.8)
    arc('Slotted track',p(0,0,6),23,2,'brass',-pi*.47,pi*.47,steps=15)
    for s in SIDES:
        stud(p(0,s*35,2.5),2.2)
        disc('Stop',p(2,s*23,6),4,6,'copper',n=8)
    disc('Pivot',p(0,0,6),12,7,'iron')
    stud(p(0,0,10),5)
    for key,s in [('released',1),('latched',-1)]:
        shutter(key,'Lever '+key,key=='released')
        rod('Traction arm',p(0,0,11),p(15,s*31,14),3,'steel')
        rod('Lacquer handle',p(5,s*31,14),p(26,s*31,14),6,'silk',n=12)
        for x in (6,24):
            disc('Grip ferrule',p(x,s*31,14),6,3,'gold',X,10)


@at(135,wall(411,244,42),'Repair turntable. The engraved jack rolls with the messenger. C3 can change district in place, while a physical move selects C4.')
def turntable():
    panel('Axis',p(0,-5,-10),(11,57,10),'iron')
    for k in (-1,0,1):
        q=p(0,18*k,-1)
        disc('Rotary plate',q,25,7,'brass',U,18)
        disc('Kerf',q+U*4,23,3,'coal',U,18)
    for side in SIDES:
        stud(p(side*19,21,3),2)
        stud(p(side*19,-21,3),2)
    panel('Window',p(0,0,14),(43,38,14),'gold',3)
    panel('Turned aperture',p(0,0,22),(40,35,4),'ink')
    for key,jack,vid in [('covered','--','--'),('original','C3','20'),('reassigned','C3','10'),('spare','C4','10')]:
        shutter(key,'Jack '+jack+' · '+vid,key=='original')
        chip(p(0,8,24.2),jack,10.7)
        chip(p(0,-8,24.2),vid,10.7,'amber' if vid=='20' else 'glass' if vid=='10' else 'steel')
        if key!='covered':
            panel('Index nib',p({'original':-12,'reassigned':0,'spare':12}[key],22,13),(5,11,6),'silk')


@at(136,wall(588,102,22),'Folding isolation barrier. Its crossed arms lower over the messenger shutters only on The Closed Postern.')
def barrier():
    for side in SIDES:
        panel('Ceiling hinge',p(side*76,11,-7),(13,27,14),'iron',2)
        disc('Hinge boss',p(side*76,2,1),9,11,'brass')
        stud(p(side*76,2,7),4)
    rod('Spring mandrel',p(-81,0),p(81,0),8,'copper',12)
    for i in range(-3,4):
        disc('Reel flange',p(i*13,0),11,5,'brass',X,12)
    for side in SIDES:
        disc('Pawl',p(side*80,0),12,6,'iron',X,10)
        stud(p(side*80,0,9),3)
    shutter('isolated','Lowered barrier')
    for side in SIDES:
        a,b,c=p(side*76,0,8),p(side*110,-28,30),p(side*110,-69,56)
        d=p(side*78,-127,95)
        beam('Folding arm',a,b,6,6,'brass')
        beam('Vertical guide',b,c,6,6,'brass')
        beam('Scissor arm',c,d,6,6,'silk')
        for centre in (b,c):
            disc('Knuckle',centre,6,9,'gold',n=9)
    q=p(0,-126,96)
    panel('Stop beam',q,(206,28,10),'seal',3)
    for i in range(-3,4):
        panel('Safety stripe',q+p(28*i,0,6),(11,22,2),'ivory',.6,-.44)
    chip(trim(q+F*7,111,27,'felt'),'ISOLATED',11.7)


@at(137,wall(93,185,82),'Protection file. Folios tied to the Mirror Inspector’s station carry the P shortcut. A tied file claims no completed investigation.')
def folio():
    panel('Hanging frame',p(0,8,-8),(17,60,10),'iron')
    arc('Loop',p(0,25),10,2.7,'gold',0,pi,steps=12)
    for j in range(3):
        q=p(5-j*3,9-5*j,4*j)
        panel('Docket insert',q,(48,37,3),'oak' if j==0 else 'vellum',.8,-.1+j*.07)
        panel('Thumb tab',q+p(13-j*13,18),(14,11,2),'teal' if j%2 else 'silk',1)
    plate('Pouch',p(0,-6,11),[(-26,-15),(26,-15),(30,12),(11,12),(5,6),(-5,6),(-11,12),(-30,12)],5,'jade',1.2)
    disc('Escutcheon',p(0,-7,15),13,4,'gold',n=9)
    chip(p(0,-7,17.2),'P',12,'ink')


@at(138,wall(213,100,67),'Neighbor parcel. Two blank port tags and a C03 routing label point back to the Exchange readings. No advertised pair is assumed.')
def parcel():
    box('Wrapping paper',O,(65,29,27),'oak',2.8)
    for side in SIDES:
        box('Cord',V((side*19,0,0)),(4,32,30),'vellum',1)
        rod('Luggage rack',V((-44,side*9,-14)),V((44,side*9,-14)),2.5,'iron')
        rod('Hanger',p(side*41,-11,-3),p(side*41,27,-7),2,'brass')
        wire('Bow',[p(0,13),p(side*11,24),p(side*18,21),p(side*12,17),p(0,13)],1.8,'gold')
        panel('Pairing tab',p(side*24,-4,17),(11,13,2),'ivory',.8,side*.18)
        stud(p(side*24,1,18),1,'copper')
    chip(trim(p(0,-3,14),39,18),'C03',9.8)


@at(139,wall(309,227,94),'Verdict platen. A screw press holds a blank form during deliberation. Only the current signed ruling marks it.')
def platen():
    panel('Wall brace',p(-9,-31,-4),(73,9,12),'copper')
    panel('Footing',p(0,-28),(51,9,21),'iron',1.8)
    for side in SIDES:
        rod('Guide',p(side*19,-27),p(side*19,27),3,'gold')
        stud(p(side*19,-28,10),2.7)
    panel('Moving throat',p(0,21),(49,8,13),'teal')
    rod('Screw',p(0,11),p(0,37),4,'copper')
    for j in range(3):
        disc('Thread',p(0,11+5*j),6,2,'steel',U,8)
    rod('Tee',p(-14,37),p(14,37),2.2,'gold')
    for k in SIDES:
        stud(p(k*14,37),4,'silk')
    panel('Press head',p(0,11,3),(31,8,15),'brass')
    panel('Blank form',p(0,-9,9),(29,30,5),'vellum')
    for key,text in [('crown','E1'),('branch','E2'),('isolated','E3')]:
        shutter(key,'Stamp '+text,key=='crown')
        chip(p(0,-8,12),text,11,'felt')
        panel('Impression',p(0,-18,12),(20,2,1),'seal',.3)


@at(140,wall(766,240,68),'Retest lamps. A local reply and a rehearsed failure have separate shutters. The second lens stays dark on a Courier verdict.')
def lamps():
    for side in SIDES:
        rod('Lamp bridge',p(-36,side*30,-6),p(44,side*30,-6),3,'brass')
    panel('Separator',O,(48,117,16),'coal',4)
    panel('Lamp plate',F*8,(44,111,6),'brass',2.3)
    panel('Enamel backing',F*11,(41,107,4),'ink',1.5)
    for y,word in [(32,'ARP'),(-19,'LOSS')]:
        q=p(0,y,12)
        bevel_rim(q,17,6,'night')
        chip(p(0,y-24,13.3),word,9.3,'vellum')
    for key,y in [('confirmed',32),('rehearsed',-19)]:
        shutter(key,'Observed '+key,True)
        q=p(0,y,16)
        disc('Cut glass',q,13,5,'teal')
        check(q+F*3,8)
    shutter('silent','Request unanswered')
    cross(p(0,32,19),7)


@at(141,wall(380,102,70),'Echo counter for the VLAN 20 comparison stop C5. One copy on the wrong district and zero copies after repair are both measurements.')
def counter():
    for side in SIDES:
        rod('Ceiling strap',p(side*23,10,-5),p(side*23,41,-8),2.4,'brass')
    panel('Counter case',O,(141,31,19),'patina',3)
    panel('Counter border',p(0,0,10),(136,25,6),'gold')
    panel('Counter face',p(0,0,13),(131,21,3),'ink')
    for side in SIDES:
        turned('Thumb screw',p(side*70,0,0),[(8,0),(9,5),(8,9)],'brass',X*side,10)
        stud(p(side*69,0,9),2)
    chip(p(-14,0,15),'C5 COPIES',10.8)
    panel('Wheel slot',p(47,0,15),(24,21,3),'night')
    for key,word in [('c5One','1'),('c5Zero','0'),('pending','?')]:
        shutter(key,'Copies '+word,key=='c5One')
        chip(p(47,0,17),word,13,'amber' if word=='1' else 'glass')


@at(142,deck(100,445),'Preparation latch. A key tongue slides home under the verdict seal. It stays clear of the inspector and her files.')
def latch():
    foot(O,35,21)
    box('Bench sill',Z*10,(48,30,19),'elm',2.6)
    q=p(0,22,12)
    panel('Latch housing',q,(46,32,11),'teal',2.5)
    for side in SIDES:
        for step in SIDES:
            stud(q+p(side*18,step*11,6),2,'gold')
    disc('Key boss',q+F*6,10,6,'brass',n=12)
    disc('Hole',q+p(0,1,10),4,3,'coal',n=8)
    panel('Key slot',q+p(0,-4,10),(4,9,3),'coal',.8)
    for key,lift in [('latched',0),('released',12)]:
        shutter(key,'Bow '+key,key=='released')
        b=q+p(0,18+lift,-2)
        arc('Shackle',b,13,4,'gold',0,pi,steps=14)
        for side in SIDES:
            length=14+lift if side==1 else 14-.75*lift
            rod('Catch',b+side*13*X,b+p(13*side,-length),4,'gold')


# C12 • The post and the road have separate locks. Only the former serves
# this city. A packet keeps its destination throughout the local handoff.

@at(143,wall(620,295,60),'Handoff pigeonhole. A brass two-level runner indexes the right shelf. The pointer drops from incoming to archive only on filing.')
def cubby():
    for k in (-1,0,1):
        q=p(0,23*k-5)
        panel('Shelf cap',q,(72,4,7),'brass',1.2)
        for s in SIDES:
            stud(q+p(s*34,0,4),1.4)
    for x in (-34,0,34):
        panel('Runner',p(x,-6),(4,50,8),'patina',1)
    # The open right apertures leave the moving letter in the room visible.
    for k in SIDES:
        q=p(-18,12*k-5,4)
        panel('Blank drawer',q,(28,20,7),'teal',1.3)
        arc('Pull',q+F*4,6,1.4,'gold',pi,2*pi,steps=10)
        for s in SIDES:
            stud(q+p(s*6,0,4),1.4)
    for key,slot in [('unfiled',9),('filed',-17)]:
        shutter(key,'Pointer '+key,key=='unfiled')
        plate('Brass index',p(-7,slot,10),[(-6,-2),(3,-2),(3,-6),(10,0),(3,6),(3,2),(-6,2)],3,'lamp',.65)


@at(144,wall(427,244,90),'Alder seal. A spring arch, turned grip and lock ring surround the die on the post. Only an actual C12 receipt exposes the stamped check.')
def seal():
    # A removable press fits the support spindle on the original bench.
    q=V((0,108,133))-wall(600,244,90)
    turned('Stamp barrel',q,[(22,0),(23,5),(18,9),(16,13),(10,20),(10,29),(14,34),(13,39)],'copper',n=18)
    turned('Redwood grip',q,[(12,31),(20,36),(21,40),(17,47),(14,49),(9,51)],'seal',n=20)
    for radius,z in [(22,7),(13,17),(12,28),(19,45)]:
        disc('Grip ring',q+Z*z,radius,2.4,'gold',Z,18)
    for side in SIDES:
        base=q+p(side*19,0,5)
        wire('Stamp spring',[base,base+p(side*6,6),base+p(side*5,18),base+p(side*1,22)],2.4,'brass')
    b=q+p(0,10,23)
    panel('Die block',b-F*4,(26,21,8),'brass',2.6)
    bevel_rim(b,12,7,'night')
    shutter('received','Local gateway receipt',True)
    check(b+F*3,7)
    disc('Seal impression',q+Z*52,10,2,'gold',Z,8)


@at(145,wall(197,126,116),'Distant route mural. Separate lapis, copper and ivory ridges stand in relief. A winding brass road ends at an open question.')
def mural():
    panel('Painted surround',O,(153,81,13),'iron',4.6)
    panel('Gilt edge',F*7,(148,76,6),'gold',2.5)
    panel('Sky enamel',F*10,(142,70,6),'ink',1.6)
    for k in SIDES:
        rod('Hanger',p(k*52,36,-3),p(k*52,63,-4),3,'brass')
        stud(p(k*52,60,0),4)
        for j in SIDES:
            stud(p(k*73,j*35,10),2.7,'gold')
    arc('Flare',p(29,9,15),17,1.8,'glass',.35,2.82,steps=18)
    disc('Low sun',p(29,9,15),12,3,'amber',n=19)
    plate('High peaks',F*16,[(-69,-32),(69,-32),(69,9),(53,22),(29,-8),(9,9),(-13,-6),(-27,21),(-37,9),(-52,28),(-69,0)],3,'patina',.65)
    for x,y in [(-52,28),(-27,21),(53,22)]:
        plate('Snow',p(x,y,18),[(-8,-12),(-3,-9),(0,-13),(3,-9),(9,-11),(0,0)],1.6,'ivory',.21)
    plate('Going west',F*20,[(-69,-32),(69,-32),(69,-8),(45,1),(14,-8),(-4,-4),(-23,-11),(-46,1),(-69,-10)],4,'teal',.7)
    wire('Winding road',[p(x,y,23) for x,y in [(-3,-31),(11,-28),(15,-24),(9,-20),(-12,-16),(-13,-13),(-1,-9),(1,-5)]],
         [4.6,4.4,4,3.5,2.9,2.5,2.2,1.8],'gold',7)
    disc('Open destination',p(1,10,22),13.5,5,'night',n=15)
    chip(p(1,10,25),'?',17,'lamp')
    for j in range(6):
        x=(-1 if j<3 else 1)*(39+j%3*10)
        for radius,z in [(7,-22),(5,-15)]:
            plate('Enamel fir',p(x,z+(j%2)*4,24),[(-radius,-6),(radius,-6),(0,10)],3,'ink',.31)


@at(146,deck(1014,399),'Two-layer packet window. The enclosed IP is visible for a service dispatch before and after the local gateway sends its receipt.')
def window():
    foot(O,112,28)
    for s in SIDES:
        q=X*s*73+Y*17
        box('Boot',q+4*Z,(20,34,8),'coal',1.6)
        turned('Lectern post',q,[(7,6),(8,12),(5,14),(4,31),(7,35)],'brass',n=10)
    base=p(0,30,21)
    panel('Envelope back',base,(182,58,13),'ink',3.5)
    panel('Paper fold',base+F*6,(174,54,5),'vellum',1.6)
    for s in SIDES:
        q=base+p(s*86,22,9)
        rod('Corner seam',q,base+p(s*14,-13,9),1.6,'elm')
        rod('Lower seam',q-43*U,base+p(s*50,0,9),1.6,'elm')
        disc('Corner boss',q-F*3,4,5,'gold',n=10)
    face=trim(base+F*10,161,22,'night')
    chip(base+p(0,19.7,10),'IP',9.2,'ink')
    shutter('addressed','Supplied remote destination',True)
    glyphs['.']='2324'
    etch(face,'198.51.100.7',12,'ivory',wide=.68,stroke=.15,tracking=.25)
    shutter('sealed','No local service')
    panel('Transverse bar',face,(102,6,3),'silk')


@at(147,wall(703,260,124),'Boundary gate. Two hinged wrought leaves meet at a permanent stop. Nothing in the local exercise unlatches the Wilderness road.')
def wicket():
    for s in SIDES:
        base=p(s*31,-29)
        turned('Wicket post',base,[(5,-13),(7,-6),(4,1),(4,57),(6,62),(3,68)],'brass',U,10)
        stud(base+U*68,5,'gold',U)
        for z in (-17,22):
            rod('Rail',p(0,z),p(s*32,z),3,'iron')
            disc('Hinge',p(s*30,z),5,7,'copper',U,9)
        for x in (9,21):
            rod('Lance',p(s*x,-22),p(s*x,29),2.1,'ink')
            plate('Trefoil',p(s*x,29),[(-4,2),(0,-4),(4,2),(0,10)],4,'gold',.5)
    panel('Crossbar',p(0,2,4),(66,8,6),'coal',1.2)
    disc('Stop trim',p(0,3,10),17,8,'gold')
    disc('Stop enamel',p(0,3,15),14,4,'seal')
    panel('Permanent stop',p(0,3,18),(21,5,2),'ivory',.7)


@at(148,wall(587,245,78),'Maintenance quill. A cut-glass inkstand grips a long barbed feather. Its folded leaf matches the blank line in the notebook.')
def quill():
    q=V((-3,102,135))-wall(600,245,78)
    box('Square foot',q+Z*2,(33,33,5),'brass',2)
    turned('Bottle',q,[(14,0),(18,5),(17,16),(12,22),(11,27)],'teal',n=10,smooth=False)
    disc('Brass collar',q+Z*23,14,5,'gold',Z,12)
    disc('Ink',q+Z*26,10,3,'night',Z,13)
    disc('Medallion',q+p(0,6,14),6,3,'brass',n=10)
    stud(q+p(0,6,16),3,'glass')
    nib=q+p(2,20,1)
    tip=nib+p(48,28,6)
    rod('Nib',nib,tip,2.8,'brass',n=8,end=1)
    stem=tip-nib
    flank=(stem.cross(F)).normalized()
    for j in range(7):
        at=nib+stem*(.24+j*.091)
        width=12-abs(j-3)*1.5
        for side in SIDES:
            end=at+flank*width*side+stem*.16
            feather=[at,at+stem*.13,end,end-stem*(.08+j*.005)]
            if side==1:
                feather.reverse()
            mesh('Separate vane',at,[v-at for v in feather],[(0,1,2,3)],'ivory' if side==1 else 'vellum')
    wire('Golden spine',[nib+F*2,nib+stem*.46+F*2,tip+F*2],[1.5,1.2,.52],'gold')


@at(149,wall(79,257,74),'Charter archive wheel. Rolled records surround a sealed current-run window. Turning back to the Hall cannot reopen the signed charter.')
def archive():
    panel('Record rack',p(-15,0,-13),(97,19,15),'iron',2)
    for s in SIDES:
        panel('Clamp',p(-36,16*s,-6),(38,6,13),'brass',1.6)
    disc('Drum',O,35,23,'elm',n=18)
    for i in range(8):
        q=rim(i*pi/4,28)
        disc('Leather sleeve',q,9,29,'brass',n=12)
        disc('Scroll end',q+F*16,7,4,'vellum',n=10)
        disc('Hollow core',q+F*18,3,2,'elm',n=8)
    arc('Retaining belt',F*13,36,2.6,'gold',steps=32)
    a=bevel_rim(F*16,21,8,'ink')
    for key,word in [('waiting','-'),('crown','E1'),('branch','E2'),('sealed','E3')]:
        shutter(key,'Current seal '+word,key=='crown')
        chip(a,word,13,'lamp' if key=='sealed' else 'ivory')


@at(150,deck(921,476),'Return turnboard. A pivoted hand points from the mail desk toward the walk sign back to the Hall.')
def turnboard():
    foot(O,54,19)
    turned('Stanchion',O,[(26,0),(26,5),(19,10),(9,14),(6,25),(5,57),(10,62),(5,68)],'iron',n=14)
    for z,r in [(8,23),(22,10),(60,11)]:
        disc('Foot band',Z*z,r,5,'gold',Z,12)
    stud(Z*68,7,'amber',Z)
    a=p(-19,37,38)
    outline=[(-65,0),(-39,-18),(-39,-12),(45,-12),(54,0),(45,12),(-39,12),(-39,18)]
    plate('Carved pointer',a,outline,10,'gold',1.5)
    plate('Enamel inset',a+F*5,[(x*.93,y*.86) for x,y in outline],3,'teal',.7)
    chip(a+p(0,0,7),'HALL',13)
    for s in SIDES:
        stud(a+p(s*34,0,7),2.5)
