# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The hearing, the post and the living tree. All dimensions in drawing units."""
from math import pi, tau, cos, sin
from metalwork import (
    O, X, Y, Z, V, U, F, SIDES, p, wall, deck, rim, mesh, box, panel, beam, plate,
    turned, disc, rod, wire, arc, stud, foot, wheel, trim, bud, section, etch,
)


def scales():
    # The bronze beam fits over the continuous oak bed of the existing
    # balance. The rolled rims and separate wires meet the two felt pans.
    for k in SIDES:
        end = p(178*k,-11)
        curve = [O,p(55*k,3),p(108*k,1),p(153*k,-6),end]
        wire('Hollow beam',curve,[12,11,8,7,5],'teal',10)
        wire('Top chord',[q+p(0,5,7) for q in curve],2.2,'gold')
        wire('Lower brace',[p(24*k,-13),p(48*k,-19),p(93*k,-16),p(148*k,-8)],3,'brass')
        for i in range(10):
            q = p(k*(47+10*i),-3-(i-4)**2*.25,11)
            rod('Graduation',q,q+U*(6 if i%3==0 else 3),1,'ivory',5)
        panel("Yoke socket",end,(21,26,8),"iron",2.5)
        disc('Clevis',end,12,10,'copper',n=12)
        disc('Swivel',end+F*5,8,3,'gold')
        stud(end+F*7,5,'ink')
        q = end+p(0,-76)
        for side in SIDES:
            wire('Suspension',[end,p(k*178+side*31,-51),q+X*side*55],2,'coal')
            disc('Hinge',q+X*side*55,5,5,'gold')
        wire('Scale boat',[q+p(x,y) for x,y in ((-58,0),(-46,-9),(-20,-19),(0,-22),(20,-19),(46,-9),(58,0))],
             [4,6,8,9,8,6,4],'teal')
        wire('Lip',[q+p(x,y,7) for x,y in ((-58,0),(-46,-7),(-20,-12),(0,-13),(20,-12),(46,-7),(58,0))],2.2,'gold')
        stud(q+p(0,-22,9),5)
        bowl = q-Z*55.5+Y*110.2
        turned('Hearing bowl',bowl,[(10,-21),(24,-16),(49,-8),(57,-1),
               (57,2),(52,1),(45,-6),(27,-12),(10,-16)],'brass',n=28)
        disc('Velvet inset',bowl-Z*13,24,4,'felt',Z)
        for side in SIDES:
            rod('Pan scutcheon',q+X*side*55,bowl+X*side*56,2,'gold')

    disc('Pivot',O,34,15,'coal',n=32)
    disc('Bearing',F*8,31,5,'brass',n=32)
    disc('Medallion',F*11,27,4,'ink',n=32)
    arc('Gauge line',F*13,28,1,'gold')
    etch(F*14,'BID',13)
    for k in SIDES:
        stud(p(0,19*k,14),2.2)


def root_seal():
    for k in SIDES:
        panel('Docket ribbon',p(10*k,-5,-8),(11,31,3),'felt',.9,.36*k)
        panel('Ribbon thread',p(10*k,-6,-6),(3,31,1.5),'brass',.5,.36*k)
    disc('Seal cradle',O,18.5,9,'coal',n=18)
    disc('Burnt bronze',F*4,16,5,'brass')
    arc('Pressing ring',F*7,14,1.6,'gold')
    for state,value in [('open','?'),('alder','A'),('birch','B')]:
        section('Wax · '+state,state,state=='open')
        disc('Wax impression',F*8,13,4,'ink' if state=='open' else 'seal',n=14)
        etch(F*10,value,13,'ivory',stroke=.16)


def ruler():
    panel('Rule',O,(135,30,9),'elm',2)
    panel('Inlaid ivory',F*5,(131,26,3),'vellum')
    for i in range(25):
        x = -60+5*i
        panel('Brass cut',p(x,8,7),(1.3,10 if i%3==0 else 5,1),'ink',.2)
    etch(p(-13,-4,7),'COST +4',10,'night',wide=.61,stroke=.17)
    for k in SIDES:
        panel('Endstop',X*k*66,(7,34,13),'gold',2)
        rod('Hanging cable',p(k*50,14,-2),p(k*50,42,-6),1.8,'ink')
        stud(p(k*66,0,7))
    panel('Cursor clamp',p(39,0,9),(20,36,8),'teal',2)
    plate('Pointer',p(39,0,14),[(-6,-6),(6,-6),(0,7)],2,'gold')
    stud(p(39,-11,14))


def crown():
    turned('Diadem',O,[(24,0),(29,5),(30,14),(33,18),(34,24)],'brass',n=24)
    for h,r in [(3,28),(13,31),(22,35)]:
        disc('Fillet',Z*h,r,3,'gold',Z,24)
    for i in range(9):
        t = tau*(i+.25)/9
        at = rim(t,30,Y)
        tip = at*1.15+Z*(40+5*(i%2))
        wing = rim(t+pi/2,12,Y)
        mid = at+Z*20
        mesh('Crown point',O,[mid-wing,mid+wing,tip,mid+at*.13+Z*5],
             [(0,1,3),(1,2,3),(2,0,3),(2,1,0)],'gold')
        stud(tip,3,'ivory',Z)
        stud(at+Z*11,4,'jade',at.normalized())
    for k in (-1,0,1):
        m = p(k*18,27,34)
        plate('High point',m,[(-10,-9),(10,-9),(3,11),(0,15),(-3,11)],4,'gold',1.25)
        panel('Rouge inlay',m+F*3,(8,8,3),'seal',.8,pi/4)
        stud(m+p(0,15,1),3,'ivory')
    for k in SIDES:
        rod('Crown stay',Z*12+X*k*20-Y*24,p(k*20,10,83),2,'brass')
    q = trim(p(0,10,87),72,18)
    etch(q,'PRIORITY',9,wide=.54,tracking=.28,stroke=.17)


def die():
    # The six facelets stand for six octets. No address value on this
    # weight gives away the comparison between Birch and Cedar.
    a = Z*23
    box('Brass die',a,(48,48,46),'gold',5)
    for normal in (X,-X,Y,-Y,Z,-Z):
        q = a+normal*23
        box('Inset tile',q,(39,39,5),'ink' if normal==-Y else 'teal',2,normal)
        if normal==-Y:
            etch(q-Y*3+Z*6,'MAC',11,'ivory',Z,stroke=.16)
        else:
            right = normal.orthogonal().normalized()
            up = right.cross(normal)
            for j in (-1,0,1):
                for k in SIDES:
                    stud(q+normal*2.5+right*k*7+up*j*11,3,'ivory',normal)


def lectern():
    foot(O,52,32)
    box('Footing',Z*5,(78,42,10),'coal',3)
    box('Gilt step',Z*10,(72,36,5),'brass',2)
    for k in SIDES:
        turned('Fluted shaft',X*k*23,[(10,12),(9,17),(6,23),(6,57),(10,62)],'teal',n=8)
        for z in (19,50):
            disc('Collar',X*k*23+Z*z,8,5,'gold',Z,n=10)
    top = Z*68
    panel('Raked stand',top,(89,60,10),'elm',3)
    panel('Leaf of paper',top+F*6,(74,52,4),'vellum')
    for k in SIDES:
        disc('Rolled paper',top+p(k*32,0,8),5,53,'ivory',U,n=10)
    etch(top+p(0,12,9),'BPDU',10,'night',stroke=.17)
    for i,l in enumerate((35,41,29,35)):
        panel('Transcript',top+p(-20+l/2,1-i*5,9),(l,1.4,1),'copper',.22)
    disc('Witness seal',top+p(17,-13,12),8,4,'seal',n=12)
    stud(top+p(17,-13,14),3)
    rod('Quill',top+p(7,-22,13),top+p(33,27,14),1.6,'iron')
    bud(top+p(25,10,14),p(18,33),8)


def abacus():
    panel('Travelling case',O,(98,63,11),'ink',3)
    for k in SIDES:
        panel('Stile',p(k*47,0,4),(8,70,13),'copper',2)
        for j in SIDES:
            stud(p(k*47,29*j,11),3)
        rod('Tie',p(k*41,28),p(k*41,51,-6),2,'brass')
    etch(p(0,19,6),'TX PORT',10,stroke=.17)
    for i in range(2):
        q = p(0,2-i*21,11)
        rod('Bead axle',q-X*44,q+X*44,2,'gold')
        for j in range(5):
            disc('Counting bead',q+X*(10*j-34+(24 if j>=i+2 else 0)),7,9,
                 'vellum' if j>=i+2 else 'jade',X,10)


def sash():
    rod('Royal spar',X*-37,X*37,4,'gold')
    for k in SIDES:
        rod('Hook',X*k*28,X*k*28+U*19,2,'gold')
        stud(X*k*36,6)
    plate('Swallowtail',F,[(-29,-63),(0,-51),(29,-63),(29,1),(-29,1)],5,'felt',1.5)
    for k in SIDES:
        wire('Gilt edge',[p(0,-46,4),p(k*25,-56,4),p(k*25,0,4)],1.8,'gold')
    etch(p(0,-14,5),'VLAN',9)
    etch(p(0,-34,5),'10',15,'amber')


def commission():
    panel('Order board',O,(92,68,10),'teal',3)
    panel('Bronze moulding',F*5,(84,60,5),'brass',2)
    panel('Document well',F*8,(79,54,4),'ink')
    for k in SIDES:
        rod('Jury rail hook',p(k*32,31),p(k*32,53,-5),2,'gold')
        disc('Blank spool',p(0,k*25,11),5,84,'oak',X,12)
        for j in SIDES:
            disc('Finial',p(j*40,k*25,11),7,7,'gold',X,10)
    etch(p(0,0,11),'ORDERS',10)
    section('Signed Span Works charter','spanWorks',False)
    panel('Commission',F*14,(70,47,4),'vellum')
    etch(p(0,11,17),'SPAN',10,'ink',stroke=.18)
    for i in range(3):
        panel('Work order',p(-9,-i*6,17),(37-i*4,2,1),'copper',.3)
    disc('Signed seal',p(20,-11,19),9,5,'seal')
    stud(p(20,-11,22),3)


def coupling():
    foot(O,52,26)
    box('Wedge',Z*6,(84,33,12),'ink',3)
    at = Z*27
    for k in SIDES:
        q = at+k*X*23
        turned('Split flange',q,[(14,-18),(19,-13),(18,-8),(12,-4),(12,14),(9,18)],'brass',k*X,12)
        disc('End socket',q+k*X*17,8,5,'ink',X,10)
        for i in (0,8):
            disc('Lock ring',q+k*X*i,14,4,'teal',X)
        for j in (-1,0,1):
            stud(q-X*k*12-Y*17+Z*j*9,2,'steel',-Y)
        box('Support',q-Z*14,(12,18,12),'copper',2)
    disc('Replacement collar',at,18,11,'steel',X,10)
    for k in SIDES:
        panel('Release catch',at-Y*15+k*X*4,(6,14,5),'silk')


def rehearsal():
    foot(O,41,26)
    box('Foot',Z*5,(64,31,10),'iron',3)
    turned('Iron neck',O,[(24,7),(16,15),(13,39),(15,49)],'teal')
    q = Z*42-Y*15
    disc('Rehearsal drum',q,27,17,'coal')
    arc('Forked grip',q+F*10,22,4,'gold')
    for a in (0,tau/3,2*tau/3):
        rod('Crank spoke',q+F*11,q+F*11+rim(a,23),2,'copper')
    disc('Axle',q+F*12,9,8,'steel',n=8)
    beam('Crank arm',q+F*18,q+p(-26,19,18),7,5,'brass')
    rod('Handle',q+p(-26,19,18),q+p(-26,19,37),4,'silk')
    stud(q+p(-26,19,37),4)


def lockbox():
    foot(O,53,34)
    box('Strongbox',Z*21,(80,47,42),'elm',5)
    box('Hinged lid',Z*44,(84,49,14),'teal',3)
    box('Letter slit',Z*51,(46,8,3),'night')
    for k in SIDES:
        box('Brass corners',X*k*34+Z*25,(9,50,50),'brass',2)
        for j in range(3):
            stud(X*k*34+Z*(9+16*j)-Y*25,2,'gold',-Y)
    q = Z*27-Y*26
    disc('Petition lock',q,13,5,'gold',-Y,n=8)
    disc('Keyhole',q-Y*4+Z*3,4,4,'night',-Y,n=8)
    box('Keyway',q-Y*5-Z*2,(4,3,8),'night',.6)


pieces = {
    81: (wall(600,194,40),scales,'Twin graduated arms, a removable BID pivot and two curved scale boats on the hearing balance.'),
    82: (wall(600,361,-2),root_seal,'Wax and ribbon below the service window. Only a recorded election shows an initial.'),
    83: (wall(306,211,72),ruler,'Court rule. The +4 cursor is local to this receiving-cost profile.'),
    84: (V((-178,108,103)),crown,'Priority crown seated on the western felt pan.'),
    85: (V((178,108,103)),die,'Six-faced address weight on the eastern felt pan.'),
    86: (deck(93,413),lectern,'The rolled report and quill stand beside the Switchmaster.'),
    87: (wall(900,207,79),abacus,'Sending-port beads hang from the right-hand jury rail.'),
    88: (wall(160,169,46),sash,'Swallowtail for the Court VLAN beside the report lectern.'),
    89: (wall(1038,207,76),commission,'Orders hang apart from the verdict. The signed sheet only unrolls for Span Works.'),
    90: (deck(1064,483),coupling,'Divided replacement sleeve on a transport cradle.'),
    91: (deck(1150,458),rehearsal,'Rehearsal winding drum and offset hand crank by the spare sleeve.'),
    92: (deck(322,473),lockbox,'A separate brass-strapped box for the petitions.'),
}


def aerial():
    turned('Slotted sleeve',O,[(18,-41),(31,-37),(33,-31),(28,-27),(17,15),(28,27),(22,32)],'teal')
    for k in SIDES:
        brace = p(k*42,-27,-17)
        beam('Blade support',brace,p(k*18,33,-17),7,14,'brass',2)
        panel('Clamp foot',brace,(21,14,20),'ink',2)
        stud(brace+F*11,5)
        wire('Cable boot',[p(k*13,-13,17),p(k*20,-24,15),brace],3,'iron')
    q = p(0,1,23)
    disc('Ball joint',q,23,19,'coal')
    disc('Hex lock',q+F*10,18,8,'brass',n=6)
    disc('Rotary trim',q+F*15,12,4,'teal')
    panel('Nut slot',q+F*18,(19,5,3),'gold',1,.6)
    for i in range(8):
        stud(q+rim(tau*i/8,20)+F*10,1.6,'steel')


def radio_plate():
    # The A2 suffix stays with the eastern radio in every flight. It is a
    # station identifier plate, never a lamp for successful association.
    for k in SIDES:
        beam('Suspension',p(k*50,0,-10),p(k*26,35,-20),6,6,'brass')
        stud(p(k*26,35,-17),4)
    at = trim(O,133,44,'teal')
    panel('Legend stripe',at+p(0,9),(115,17,2),'ink',.7)
    etch(at+p(0,9,1.4),'EAST A2',13)
    etch(at+p(0,-10,1),'BSSID',10,'vellum',stroke=.15)
    for k in SIDES:
        for j in range(3):
            panel('Enamel cut',at+p(k*(35+j*7),-10,1),(4,7,2),'gold',.7)


def register():
    # A mechanical register cassette occupying the column for the Swift.
    # The caller opens these shutters from the original station reading.
    panel('Cassette base',O,(111,57,10),'coal',2)
    panel('Stamped edge',F*5,(108,54,4),'gold',1.6)
    panel('Teal cover',F*7,(103,51,3),'teal')
    panel('Recess',p(0,-11,9),(98,26,2),'night',1)
    for k in SIDES:
        disc('Binding pin',p(k*42,18,8),4,13,'copper',U,n=10)
        arc('Ledger bow',p(k*42,20,11),4.7,1.6,'gold',0,pi,steps=9)
    etch(p(0,12,10),'SWIFT 11',11,'vellum',wide=.6,stroke=.16,tracking=.27)
    for state,value in (('closed','?'),('absent','NONE'),('pending','WEST WAIT'),('west','WEST'),('east','EAST')):
        section('Association · '+state,state,state=='closed')
        etch(p(0,-11,11),value,11 if state=='pending' else 15,'amber' if state=='closed' else 'ivory',
             wide=.61,stroke=.16,tracking=.28)


def tube():
    foot(O,38,23)
    box('Test cradle',Z*6,(59,35,12),'iron',3)
    disc('Arm pivot',Z*18,15,25,'brass',-Y)
    q = Z*21
    axis = (Z+X*.34).normalized()
    turned('Skywell capsule',q,[(13,0),(18,6),(17,16),(15,22),(14,62),(17,70),(17,75),(10,79)],'teal',axis)
    for dz in (8,16,65,74):
        disc('Locking band',q+axis*dz,18,5,'gold',axis,14)
    for k in SIDES:
        rod('Window rails',q+axis*17+X*12*k-Y*8,q+axis*63+X*12*k-Y*8,1.8,'brass')
    v = q+axis*40-Y*15
    panel('Observation glass',v,(20,36,7),'glass',2,-.36)
    panel('Glint',v+p(-4,2,4),(3,26,2),'ivory',.6,-.36)
    at = trim(q+p(-10,6,25),35,19)
    etch(at,'RF',10)
    arc('Lift handle',q+axis*80,9,2,'brass',0,pi,steps=10)


def meter():
    # The unread meter has no pointer until the beacon inspection.
    disc('Case',O,56,15,'coal',n=32)
    disc('Beaten rim',F*8,51,5,'copper',n=32)
    disc('Signal scale',F*11,45,4,'vellum',n=32)
    arc('Gilt crescent',F*13,47,1.8,'gold',0,pi)
    for i in range(17):
        t = pi*(.12+.76*i/16)
        rod('Index',F*14+rim(t,28 if i%4==0 else 33),F*14+rim(t,39),1.1,'iron',5)
    arc('Range',F*14,41,2,'teal',.12*pi,.26*pi,steps=9)
    disc('Needle pivot',F*17,8,8,'brass')
    panel('Pivot slot',F*22,(10,3,2),'ink',.5,.6)
    etch(p(0,-21,15),'RF',13,'ink',stroke=.17)
    for s in ('unknown','excellent'):
        section('Field strength · '+s,s,s=='unknown')
        if s=='unknown':
            etch(p(0,20,17),'?',11,'ink',stroke=.17)
        else:
            rod('Signal pointer',p(-8,-6,18),p(32,24,18),3.3,'seal',9,.78)


def reel():
    panel('Spool back',O,(106,56,9),'coal',2)
    panel('Unwound map',F*5,(91,52,3),'ink',1.2)
    panel('Readout',p(0,-10,7),(77,24,3),'night')
    etch(p(0,12,7),'WLAN VID',10.6,'vellum',wide=.58,tracking=.25,stroke=.16)
    for k in SIDES:
        edge = p(k*46,0,8)
        disc('Ribbon roller',edge,6,47,'brass',U,12)
        for j in SIDES:
            disc('Reel end',edge+U*j*21,7,6,'teal',U,12)
            stud(edge+U*j*21+F*6,2,'gold')
    for state,value in (('covered','?'),('ten','10'),('twenty','20')):
        section('Map · '+state,state,state=='covered')
        etch(p(0,-11,9),value,15,'amber' if state=='covered' else 'ivory',stroke=.16)


def band():
    arc('Leg band',U*10,12,2.6,'gold')
    disc('Folding hinge',p(-8,10,2),4,6,'steel',U,10)
    panel('Number tag',O,(35,23,6),'gold',2)
    panel('Red enamel',F*3,(31,19,3),'seal',1)
    etch(F*5,'11',12,'ivory',tracking=.2,stroke=.18)
    for k in SIDES:
        stud(p(k*13,0,4),1.5)


def chime():
    panel('Yoke',p(0,25),(43,9,12),'elm',2)
    for k in SIDES:
        rod('Bracket',p(k*16,24),p(k*11,43,-6),2,'brass')
        stud(p(k*16,25,6),3,'gold')
    turned('Contention bell',O,[(25,-16),(25,-13),(19,-8),(13,10),(10,14),(5,16),(4,25)],'brass',n=24)
    for h,r in ((-13,26),(6,15)):
        disc('Bell moulding',Z*h,r,3,'gold',Z,24)
    rod('Clapper stem',-Z*15,-Z*26,2,'iron')
    disc('Bell clapper',-Z*25,6,7,'silk',Z,n=10)
    stud(-Y*16,4,'teal',-Y)


def ap():
    panel('Backplate',O,(78,59,17),'ink',4)
    panel('Riveted access housing',F*10,(74,53,9),'brass',3)
    panel('Door',F*15,(68,46,6),'teal',2)
    etch(p(-5,10,19),'AP',12)
    for i in range(3):
        panel('Heat slot',p(21,6+5*i,19),(11,2,2),'coal',.6)
    panel('Wired jack',p(0,-10,19),(37,19,5),'gold',1.5)
    panel('Port interior',p(0,-10,22),(30,14,3),'night')
    for k in SIDES:
        stud(p(28*k,-15,19),3,'ivory')
        for j in range(3):
            panel('Contact',p((j*4+2)*k,-7,24),(2,6,2),'brass',.3)
    wire('Wired uplink',[p(0,-13,23),p(0,-26,24),p(11,-32,17),p(37,-23,0),p(62,-18,-30)],3.2,'iron')


def lens():
    panel('Presser foot',p(25,-21,-10),(29,18,19),'teal',3)
    rod('Handle',p(15,-16,2),p(35,-32,-1),5,'copper',10,7)
    disc('Profile bezel',O,26,10,'ink',n=24)
    disc('Polished rim',F*5,24,4,'gold',n=24)
    disc('Blue glass',F*8,20,5,'teal',n=24)
    disc('Glaze',F*11,17,3,'jade',n=24)
    arc('Glass glint',F*13,15,1.5,'ivory',.53*pi,.9*pi,steps=8)
    for i in range(3):
        arc('Radio wave',p(-7,-7,13),7+i*4,1.1,'ink',.03*pi,.47*pi,steps=10)
    stud(p(-7,-7,13),2,'gold')


def hook():
    panel('Receipt hook plate',p(0,22,-12),(37,30,9),'ink',3)
    for k in SIDES:
        stud(p(k*12,25,-7),3)
    wire('Forged hook',[p(0,25,-8),p(-11,15,3),p(-14,-18,6),p(-8,-24,9),p(9,-24,11),
                          p(17,-17,13),p(17,-7,17)],[4,5,5,4,4,3,2],'brass')
    stud(p(17,-7,17),4)
    disc('Swivel',p(0,25,-6),7,9,'gold',n=8)
    section('Filed letter','receipt',False)
    panel('Receipt slip',p(0,1,7),(31,40,4),'vellum')
    etch(p(0,3,10),'W1',11,'ink',stroke=.16)
    disc('Filed seal',p(0,-12,12),5,3,'seal',n=10)


def vane():
    rod('Weather mast',p(0,-42,-5),U*17,3,'iron')
    for i in (0,12,32):
        disc('Vane collar',p(0,-i),6,5,'brass',U,n=10)
    rod('Wind arrow',p(-43,1),p(52,1),2.5,'gold')
    plate('Arrow tip',p(47,1),[(-8,-10),(15,0),(-8,10),(-3,0)],5,'gold')
    for k in SIDES:
        bud(p(-14,1,3),p(-31,k*14),7,'jade')
    disc('Compass bearing',F*3,10,11,'copper')
    panel('Compass diamond',F*10,(11,11,3),'gold',1,.78)
    for k,letter in ((-1,'W'),(1,'E')):
        etch(p(26*k,-18,1),letter,12,'ivory')


pieces.update({
    93: (wall(326,303,113),aerial,'Rotary dipole shoe and two triangular braces on the west mast.'),
    94: (wall(892,228,100),radio_plate,'Cast BSSID plate identifying the east beacon by its A2 suffix.'),
    95: (wall(609,245,17),register,'The actual Swift column, with separate closed, absent, pending and admitted readings.'),
    96: (deck(310,473),tube,'A canted sample tube in a Skywell field cradle beside the keeper.'),
    97: (wall(600,155,64),meter,'The radio meter has no pointer until beacon inspection.'),
    98: (wall(723,245,17),reel,'A brass map reel drives the real VLAN window on policy inspection.'),
    99: (wall(1021,158,92),band,'Hinged enamel tag for the Swift ending in 11, separate from either AP.'),
    100: (wall(787,145,100),chime,'Shared air chime suspended from an overhead bracket.'),
    101: (wall(874,304,90),ap,'Service door and wired uplink on the eastern radio.'),
    102: (wall(489,146,76),lens,'Blue profile glass and a wave-cut bezel on the western side of the register.'),
    103: (wall(1010,257,67),hook,'The delivery slip hangs only on a local W1 receipt, independently of the air ACK.'),
    104: (wall(156,139,150),vane,'Two folded tail vanes and a gilt arrow over the western roost.'),
})


def bpdu():
    # A folded metal leaf, with hinges and a separate faceplate suitable
    # for the rotatable field guide. No hard-coded report on its reverse.
    outline = [(-60,-2),(-44,-14),(-22,-21),(6,-20),(32,-15),(53,-5),
               (62,3),(32,17),(9,22),(-17,19),(-44,13)]
    plate('Copper leaf shell',O,outline,8,'brass',1.5)
    for i in range(len(outline)):
        (ax,ay),(bx,by) = outline[i],outline[(i+1)%len(outline)]
        tip = p(0,1,14)
        mesh('Folded enamel',O,[p(ax,ay,4),p(bx,by,4),tip],[(0,1,2)],'teal' if i%2 else 'jade')
    for k in SIDES:
        for i in range(4):
            wire('Leaf vein',[p(i*18-26,0,14),p(i*18-32,k*7,11),p(i*18-36,k*(13+i%2*5),6)],
                 [1.6,1.3,.7],'gold',5)
    wire('Stem and rib',[p(-61,-2,6),p(0,1,15),p(62,3,6),p(68,0,3),p(65,-12),p(47,-27,-9),
                         p(46,-42,-13)],2.9,'brass')
    q = trim(F*14,69,22)
    etch(q,'BPDU',13,stroke=.15)
    for k in SIDES:
        disc('Hinge',p(48*k,0,6),6,15,'copper',U,n=10)
        stud(p(48*k,0,12),3)
        arc('Reverse impression',p(0,0,-5),13,1,'gold',(k-1)*pi/2,(k+1)*pi/2,steps=14)
    disc('Maker seal',p(0,0,-5),11,3,'teal')
    for i in range(3):
        v = rim(pi/2+i*tau/3,7)-F*7
        stud(v,2,'gold',-F)
        rod('City seal',v,rim(pi/2+(i+1)*tau/3,7)-F*7,1,'gold')
    disc('Stem collar',p(46,-34,-12),6,11,'teal',U)
    panel('Receiver lug',p(46,-39,-12),(19,10,9),'copper',2)


def role_clasp():
    arm = [p(-29,-6,-6),p(-18,-17,-10),p(-15,-33,-13),p(15,-33,-13),p(18,-17,-10),p(29,-6,-6)]
    wire('Toggle arm',arm,3.5,'brass')
    panel('Lock bar',p(0,-27,-11),(19,9,7),'copper')
    trim(O,103,25)
    for k in SIDES:
        disc('Lock bearing',p(k*50,0,1),6,15,'brass',U,10)
        stud(p(k*50,0,7),2.2,'gold')
    for key,value in (('alternate','ALT'),('root','ROOT'),('designated','DES'),('prior','OLD')):
        section('Port role · '+key,key,key=='alternate')
        etch(p(-10,0,6),'C2 '+value,11,'ivory',wide=.68,tracking=.24,stroke=.15)
    section('Forwarding','forwarding',False)
    plate('Transit triangle',p(33,0,7),[(-6,-7),(7,0),(-6,7)],2,'glass')
    section('Discarding','discarding')
    for k in SIDES:
        panel('Quiet bars',p(33+k*4,0,7),(4,14,3),'amber',.7)


def lantern():
    # A separate carrier glass. The clasp immediately to its right reads
    # role and state. The fibre and switches remain independent.
    q = -Z*35
    turned('Branch socket',q,[(18,-7),(17,0),(9,9),(8,21),(13,24)],'teal')
    disc('Strap',q+Z*7,13,6,'brass',Z)
    for k in SIDES:
        wire('Cage',[q+Z*9,p(k*18,-8),p(k*18,19),p(k*7,32),p(0,34)],2.8,'brass')
        stud(p(k*18,4,2),3)
    panel('Cross head',p(0,26),(44,6,10),'gold',1)
    turned('Lamp cap',p(0,29),[(21,-4),(17,3),(5,9),(2,14)],'teal',U)
    disc('Sight glass bezel',F*5,20,11,'coal')
    arc('Signal ring',F*11,17,1.7,'gold')
    section('Carrier present','live')
    disc('Carrier glass',F*12,15,4,'amber')
    etch(F*15,'UP',10,'night',stroke=.18)


def tray():
    foot(O,55,30)
    box('Brass sole',Z*5,(85,51,10),'brass',2)
    box('Hollow bed',Z*14,(81,49,11),'ink',3)
    for k in SIDES:
        q = X*k*34+Z*28
        box('Raised ear',q,(11,48,36),'brass',2.6)
        rod('Rolled rim',q+Z*18-Y*22,q+Z*18+Y*20,4,'copper')
        stud(q-Y*25,4,'gold',-Y)
    q = trim(Z*17-Y*26,53,21,'teal')
    etch(q,'C3',12,'ivory')
    box('Letter throat',Z*25,(53,15,6),'night',1.2)


def prediction():
    panel('Pin body',O,(17,17,9),'coal',1.8,pi/4)
    panel('Gilt rim',F*5,(14,14,4),'gold',1,pi/4)
    panel('Enamel token',F*8,(11,11,3),'silk',1,pi/4)
    stud(F*10,3,'ivory')
    rod('Tack',-U*2-F*3,-U*2-F*17,2,'steel',7,.45)
    rod('Clip',-F*6,U*16-F*11,2.2,'brass')
    disc('Pin clasp',U*16-F*11,3,5,'gold',X,n=8)


def bowl():
    foot(O,42,28)
    box('Speaker foot',Z*5,(60,39,10),'ink',2)
    turned('Pedestal',O,[(26,9),(24,14),(12,18),(10,24),(14,30)],'brass',n=18)
    q = Z*32
    turned('Horn',q,[(12,-8),(23,-2),(34,9),(37,21),(35,22),(29,14),(19,6),(7,2)],
           'teal',n=28)
    arc('Turned lip',q+Z*21,36,2.3,'gold',second=Y,steps=32)
    disc('Speaking diaphragm',q+Z*8,17,3,'coal',Z)
    for i in range(-2,3):
        length = 14-abs(i)*2
        rod('Grille',q+V((-length,i*5,10)),q+V((length,i*5,10)),1.3,'gold')
    for k in SIDES:
        arc('Side handle',q+p(k*33,3),10,2.3,'brass')
    for i in range(3):
        arc('Echoes',q-Y*26+Z*6,4+4*i,1.25,'gold',1.2*pi,1.8*pi,steps=10)


def clock():
    for k in SIDES:
        wire('Spring brace',[p(24*k,17),p(46*k,21),p(55*k,7),p(53*k,-7),p(25*k,-16)],3,'brass')
        wheel(p(46*k,4,-4),14,8)
    disc('Clock face',O,33,11,'coal',n=32)
    disc('Ivory ring',F*6,29,4,'gold',n=32)
    disc('Black number bed',F*9,26,4,'ink',n=32)
    for i in range(12):
        a = tau*i/12
        panel('Hour',F*12+rim(a,21),(7 if i%3==0 else 4,2,1),'ivory',.3,a)
    for arm in (p(-9,9),p(16,5)):
        rod('Hand',F*15,F*15+arm,2.4,'gold',7,.85)
    stud(F*16,4,'copper')


def drive():
    disc('Flame shield',O,29,9,'coal',n=24)
    for k in SIDES:
        panel('Anchor lug',p(k*25,2),(13,23,7),'teal',2)
        stud(p(k*27,2,4),3)
    wheel(p(0,0,9),28,12)


def observatory():
    panel('Tilt yoke',p(0,-14,-6),(47,20,12),'iron',3)
    for k in SIDES:
        rod('Axle',p(k*16,-7),p(k*32,-7),5,'gold')
        wire('Bracket',[p(k*30,-7),p(k*26,-22,-6),p(k*13,-24,-9)],3.4,'copper')
    turned('Focusable tube',O,[(19,-16),(21,-9),(22,3),(24,13),(24,17)],'ink',F,28)
    for at in (-4,10,16):
        disc('Rack ring',F*at,25,4,'brass',n=24)
    disc('Silver edge',F*19,22,4,'gold',n=24)
    turned('Optical glass',O,[(20,20),(18,24),(12,26),(3,28)],'teal',F,28)
    arc('Glass arc',F*26,14,2.1,'glass',.52*pi,.99*pi,steps=11)
    stud(p(-6,9,29),3.3,'ivory')
    stud(p(-1,12,29),1.6,'ivory')


def counter():
    trim(O,135,30)
    for k in SIDES:
        q = p(k*53,-41-k*20,-16)
        rod('Stanchion',p(k*53,-9,-4),q,3,'iron')
        disc('Lock nut',q,6,6,'brass',n=8)
    panel('Window',p(47,0,6),(26,25,3),'night')
    etch(p(-13,0,6),'CEDAR COST',10,'ivory',wide=.69,tracking=.22,stroke=.15)
    for key,value in (('zero','0'),('four','4'),('eight','8'),('pending','-')):
        section('Cedar root cost · '+key,key,key=='four')
        etch(p(47,0,8),value,15,'amber',stroke=.18)


def trolley():
    # Two trucks ride the maintenance rail below the signalling tube.
    # Neither stop can produce a mark in the data cable.
    for k in SIDES:
        q = p(k*22,19-k*14)
        disc('Running wheel',q,8,7,'coal')
        disc('Rolling hub',q+F*4,5,3,'gold')
        stud(q+F*6,2,'copper')
        rod('Hanger',q,p(k*20,-10),2.4,'brass')
    panel('Galley',p(0,-12),(52,24,11),'teal',2)
    panel('Reinforced floor',p(0,-24),(59,6,14),'gold',1)
    for i in range(5):
        panel('Board',p(i*11-22,-12,6),(8,18,3),'copper',.9)
        stud(p(i*11-22,-7,8),1.7)
    q = p(-3,-5,10)
    disc('Inspection lens',q,9,6,'gold')
    disc('Blue centre',q+F*4,6,4,'glass')
    rod('Lens handle',q+p(5,-5,4),q+p(14,-14,4),2,'ink')


def press():
    foot(O,31,23)
    box('Die plate',Z*6,(49,35,12),'iron',3)
    disc('Anvil',Z*14,17,5,'brass',Z)
    for k in SIDES:
        a = X*19*k+Y*6
        rod('Upright',a+Z*8,a+Z*49,4,'brass')
        wire('Upper arm',[a+Z*44,a+Z*49,X*13*k+Z*56,-Y*7+Z*56],5,'teal')
        disc('Rod cup',a+Z*16,6,8,'copper',Z)
        stud(a+Z*49-Y*5,3,'gold',-Y)
    disc('Screw housing',Z*56-Y*7,9,10,'copper',Z)
    turned('Charter punch',-Y*7,[(11,22),(11,28),(5,31),(4,69)],'brass')
    disc('Press head',Z*70-Y*7,8,7,'coal',Z)
    rod('Lever',Z*70-Y*7+X*19,Z*70-Y*7-X*19,2.6,'gold')
    for k in SIDES:
        stud(Z*70-Y*7+X*k*19,5,'seal',k*X)
    disc('Blank seal bed',Z*18-Y*7,9,3,'ink',Z)


def choir():
    foot(O,48,26)
    box('Choir base',Z*6,(83,37,12),'brass',3)
    box('Rack',Z*20,(80,35,23),'teal',2.6)
    for i in (-1,0,1):
        q = X*i*25+Z*31
        box('Receiving slot',q,(19,21,4),'coal')
        rod('Stem',q,q+U*13,1.8,'brass')
        bud(q+U*6,p(i*11,28-i*i*5),9,['teal','jade','patina'][i+1])
        stud(q-Z*9-Y*19,3,'gold',-Y)
    wire('Line rail',[V((-36,-19,16)),V((36,-19,16))],2,'brass')


def stamp():
    # The original checked envelope rises behind this impression. Keep the
    # embossed check distinct from the unverified prediction diamond.
    for k in SIDES:
        panel('Silk tail',p(k*6,-10,-4),(7,13,3),'seal',.9,k*.42)
    disc('Echo rosette',O,14,4,'gold',n=14)
    disc('Seal',F*3,12,4,'teal')
    wire('Matched mark',[p(-7,0,6),p(-2,-5,6),p(7,6,6)],2.2,'ivory')


def ratchet():
    disc('Ratchet drum',O,23,7,'coal',n=24)
    disc('Wheel',F*5,19,5,'teal',n=24)
    for i in range(16):
        t = i*tau/16
        panel('Tooth',rim(t,19)+F*9,(8,4,6),'gold',.9,t+.37)
    for k in range(4):
        t = k*pi/2
        panel('Spoke',rim(t,10)+F*9,(14,4,5),'brass',.7,t)
    disc('Hub',F*11,8,8,'gold',n=8)
    panel('Step lever',p(0,12,15),(5,27,5),'steel',1.5)
    disc('Turning grip',p(0,22,19),6,11,'silk',n=10)
    stud(p(0,0,18),4,'ink')


pieces.update({
    105: (wall(454,88,398),bpdu,'Hinged BPDU leaf on the western Alder socket. The back bears the municipal three-point seal.','leaf_A1'),
    106: (wall(889,297,23),role_clasp,'The C2 clasp reads its current role and a separate state mark. OLD marks the previous role during the pause.','leaf_C2'),
    107: (wall(813,298,45),lantern,'An independent round UP lens in the C2 lamp. A live carrier can coexist with the quiet bars.','leaf_C2'),
    108: (deck(953,447),tray,'Bearing rails and an open C3 throat fit around the original gated envelope.','station_C'),
    109: (wall(887,397,-38),prediction,'The tack follows the actual prediction. Unpinned at reset.','leaf_C2'),
    110: (deck(470,474),bowl,'A flared speaking bowl and diaphragm on the deck before the witness.','walk_entry'),
    111: (wall(600,61,456),clock,'Twin spring cages and an inset dial on the approved clock tower.','station_A'),
    112: (wall(127,280,120),drive,'Spoked driving gear over the western boiler grate.','station_B'),
    113: (wall(1034,190,134),observatory,'Cedar telescope on trunnions, integrated with the copper dome.','station_C'),
    114: (wall(834,95,290),counter,'Cedar local root cost. A dash covers the drum until a current calculation is available.','station_C'),
    115: (wall(868,183,207),trolley,'Two running trucks, an inspection glass and a copper-lined maintenance basket.','leaf_C1'),
    116: (deck(1027,455),press,'Separate hand screw for crew papers beside the return chute. The press does not choose a charter.','station_C'),
    117: (deck(204,454),choir,'Three staggered leaf slots on the west deck for the choir. Practice rules remain with T092.','walk_entry'),
    118: (wall(953,410,-58),stamp,'Embossed return stamp on the existing envelope. The same confirmed reply gates both.','station_C'),
    119: (wall(382,443,-143),ratchet,'An indexed ratchet on the haulage drum advances only with the recorded step.','walk_entry'),
})
