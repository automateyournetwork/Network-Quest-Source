# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Portable instruments from the Seal's Quay, District Dyers and Tagbridge.

Drawing units are 1/60 m. The face plane belongs to the three 29° room
cameras. The Quay's envelope, buoy and skiff fit over the existing stock,
float and keel. No part of the room or its cast is duplicated in a GLB.
"""
from math import cos, sin, pi, tau
from metalwork import (
    O, X, Y, Z, V, U, F, SIDES, p, wall, deck, rim, mesh, box, panel, beam, plate,
    turned, disc, rod, wire, arc, stud, foot, trim, section, etch, wheel,
)


def seat(x, y, z=0):
    return V((x - 600, y, z))


def chain(at, height, n=5):
    for i in range(n):
        a=at+U*height*(i+.5)/n
        arc('Suspension link',a,height/n*.58,1.1,'copper' if i%2 else 'gold',steps=8)


def lamp(at,r,glass='glass'):
    disc('Nickel socket',at,r+2.4,4,'coal',n=12)
    disc('Collar',at+F*2,r+1.3,2.6,'brass',n=12)
    disc('Signal glass',at+F*3.6,r,3,glass,n=10)
    arc('Reflection',at+F*5.3,r*.71,.67,'ivory',pi*.48,pi*.83,steps=5)


def pointers(at,width,kind='gold'):
    for k in SIDES:
        triangle=[(-4,-4),(3,0),(-4,4)]
        if k==1:
            triangle=[(-x,y) for x,y in reversed(triangle)]
        plate('Index',at+k*X*width,triangle,1.6,kind,.4)


def hinge(at,r):
    disc('Clevis',at,r,6,'iron',n=12)
    disc('Bronze shoulder',at+F*3,r*.78,3,'gold',n=10)
    disc('Recess',at+F*4.6,r*.52,2,'copper',n=10)
    stud(at+F*6,r*.39,'steel')


def scroll(at,w,h):
    panel('Handmade paper',at,(w,h,2.5),'ivory',1.1)
    for k in SIDES:
        q=at+U*(k*h/2)
        disc('Curl',q,4,w+4,'ivory',X,12)
        for j in SIDES:
            disc('Finial',q+j*X*(w/2+3),5,5,'gold',X,10)


def icon_mail(q,w):
    panel('Folded mail',q,(w,w*.62,3),'vellum',1)
    for k in SIDES:
        beam('Lap',q+p(k*w*.43,w*.25,1.7),q+p(0,-w*.06,1.7),1.2,1.4,'elm')
    disc('Hot wax',q+p(0,-w*.06,2),w*.1,2,'seal',n=10)


# Quay ----------------------------------------------------------------

def slate():
    foot(O,64,28)
    for k in SIDES:
        box('Felt shoe',k*X*39+Z*3,(18,34,6),'coal',2)
        beam('Oak easel',k*X*39+Y*8+Z*5,k*X*39+Z*50+Y*13,8,8,'oak',1.3)
    a=Z*38
    panel('Paneled back',a,(114,60,9),'elm',4)
    panel('Outer leaf',a+F*4,(109,55,5),'gold',2)
    panel('Chalk slate',a+F*6,(104,50,3),'ink',1.4)
    for k in SIDES:
        stud(a+p(k*47,20,8),2)
        stud(a+p(k*47,-20,8),2)
    etch(a+p(-24,11,8),'IP',12,'glass')
    etch(a+p(23,11,8),'MAC',12,'glass')
    panel('Score',a+F*8,(87,1.4,1),'steel')
    beam('Chalk stub',a+p(-34,-25,12),a+p(-17,-25,12),4,4,'ivory',1.5)
    for key,ip,mac in [('noEntry','-','-'),('cachePeer','20','0B'),('cacheGate','1','01')]:
        section('Sender · '+key,key,key=='noEntry')
        etch(a+p(-24,-12,8.3),ip,13)
        etch(a+p(23,-12,8.3),mac,13)
        if key!='noEntry':
            plate('Mapping',a+p(-1,-12,9),[(-6,-2),(0,-2),(0,-5),(7,0),(0,5),(0,2),(-6,2)],1.8,'amber')


def buoy():
    # Fitted to the original float. The sounder stands clear of the otter.
    for k in SIDES:
        beam('Cradle',p(k*17,-22),p(k*17,12),3,4,'teal')
        hinge(p(k*17,-17,1),4)
    wire('Bow',[p(-17,-12),p(-17,14),p(-10,19),p(10,19),p(17,14),p(17,-12)],2.5,'brass')
    turned('Cast bell',p(0,-6,5),[(14,0),(14,3),(10,5),(9,15),(6,18),(4,19)],'gold',U,n=20)
    disc('Bell mouth',p(0,-6,5),14.4,2.3,'copper',U)
    disc('Clapper',p(0,-10,6),4,5,'coal',n=9)
    disc('Stanchion',p(0,-21),25,6,'teal',Z)
    disc('Flotation ring',p(0,-25),26,6,'silk',Z)
    arc('Rope collar',p(0,-23),25,1.4,'gold',second=Y)
    section('ARP request · both docks','broadcast',False)
    for k in SIDES:
        angle=0 if k>0 else pi*.76
        for r in (24,31):
            arc('Call',p(0,3,6),r,1.8,'lamp',angle-.31,angle+.31,steps=10)


def envelope():
    # The paper carries the IP destination even before the envelope gets
    # a MAC address. Keep the tide press's central wax boss visible.
    for k,caption in ((-1,'IP'),(1,'MAC')):
        a=k*X*46
        panel('Envelope pocket',a,(44,51,4),'elm',1.8)
        panel('Linen',a+F*2,(41,49,3),'vellum')
        panel('Printed rule',a+F*4,(35,1.7,1),'brass')
        etch(a+p(0,11,4),caption,10,'ink',stroke=.18)
        for j in SIDES:
            stud(a+p(k*18,j*21,4),1.6,'brass')
    for k in SIDES:
        panel('Seam',p(0,k*24),(57,4,3),'oak')
    for key,number in [('paperPeer','20'),('paperFar','7'),('paperIsles','42'),('peerMac','0B'),('gateMac','01')]:
        section('Final octet · '+key,key,False)
        etch(p(-46 if key.startswith('paper') else 46,-12,4),number,13,'night',stroke=.18)


def gate_seal():
    chain(p(0,25),19,3)
    for i in range(12):
        plate('Crimp',rim(i*tau/12,23),[(-4,-3),(1,-6),(5,0),(3,6),(-4,4)],6,'seal',1)
    disc('Wax cake',O,26,9,'seal',n=24)
    disc('Gilt inlay',F*4,22,3,'gold',n=24)
    disc('Intaglio',F*6,19,3,'felt',n=24)
    for k in SIDES:
        stud(p(k*15,0,7.3),2)
    etch(F*8,'GW',12)
    section('MAC on the envelope','gateMac',False)
    disc('Impression',F*9,17,2,'ink',n=16)
    etch(F*10.3,'01',13,'lamp')


def card_stand():
    foot(O,33,24)
    disc('Plinth',Z*4,23,7,'iron',Z,16)
    disc('Edging',Z*7,22,3,'gold',Z,16)
    turned('Column',Z*9,[(14,0),(13,5),(6,10),(5,24),(7,27)],'brass',Z)
    q=Z*54
    panel('Stand',q,(65,58,7),'teal',3)
    for k in SIDES:
        panel('Inlaid corner',q+p(k*27,0,4),(4,55,3),'gold')
    scroll(q+F*6,44,41)
    etch(q+p(0,8,8),'HOP',11,'ink',stroke=.18)
    for k in SIDES:
        rod('Guide',q+p(k*22,-12,7),q+p(k*22,12,7),1.5,'copper')
    for key,word in [('via','VIA'),('direct','ON')]:
        section('Decision · '+key,key,False)
        etch(q+p(0,-8,8),word,11,'night',stroke=.17)


def hourglass():
    foot(O,28,21)
    for h in (4,70):
        disc('Ebony end',Z*h,24,8,'elm',Z)
        disc('Turned band',Z*h,25,4,'gold',Z)
    for k in SIDES:
        x=X*(20*k)
        rod('Fluted tie',x+Z*7,x+Z*70,2.7,'brass')
        for h in (10,64):
            disc('Stop',x+Z*h,4,6,'teal',Z,n=8)
    panel('Sandglass back',Z*37+Y*3,(17,55,4),'teal')
    a=Z*37
    for k in SIDES:
        wire('Glass outline',[a+p(k*12,-24,8),a+p(k*12,-17,8),a+p(k*4,-4,8),a+p(k*3,0,8),
                              a+p(k*4,4,8),a+p(k*12,17,8),a+p(k*12,24,8)],2,'glass')
    section('Question sent','waiting',False)
    plate('Upper sand',a+F*7,[(-9,19),(0,2),(9,19)],2,'amber')
    rod('Trickle',a+p(0,3,8),a+p(0,-19,8),.95,'lamp')
    section('No reply','expired',False)
    plate('Lower sand',a+F*7,[(-10,-22),(10,-22),(9,-17),(0,-11),(-9,-17)],3,'amber')
    for k in SIDES:
        beam('Closed',a+p(-7,10+k*7,10),a+p(7,10-k*7,10),3,3,'silk')


def roller():
    panel('Bolster',p(0,0,-6),(98,30,11),'iron',3)
    disc('Ticket drum',O,14,80,'brass',X,n=16)
    for k in SIDES:
        b=k*X*41
        disc('Driver',b,17,6,'copper',X,n=16)
        for i in range(9):
            pos=b+U*cos(tau*i/9)*15+F*sin(tau*i/9)*15
            box('Index tooth',pos,(9,5,5),'gold')
    panel('Job ribbon',p(0,0,13),(69,21,4),'ink',1.4)
    etch(p(0,0,15.5),'JOB',11)
    section('Courier Escort receipt only','courier',False)
    panel('Receipt paper',p(0,0,18),(71,22,3),'vellum')
    etch(p(0,0,20),'01 A3',11,'ink',stroke=.18)


def pennant():
    rod('Mast',p(-21,-46),p(-21,33),3,'brass')
    disc('Ball',p(-21,34),5,7,'gold')
    panel('Bronze socket',p(-21,-40),(10,15,9),'coal',2)
    plate('Forked silk',O,[(-19,-17),(37,-15),(22,0),(38,18),(-19,21)],3,'silk')
    for h in (-14,17):
        disc('Ring',p(-21,h),4,5,'gold',U,n=10)
    etch(p(1,2,2),'IP',13)
    section('On-link decision','direct',False)
    panel('Local fold',p(1,1,4),(34,26,2),'ink')
    etch(p(1,1,6),'20',14,'lamp')


def horn():
    # A flared, folded horn. The operator sees the question only after Send.
    beam('Swivel post',p(16,-18,-7),p(16,-44,-7),7,7,'copper')
    panel('Mount',p(16,-19,-6),(56,16,9),'teal',2.7)
    tube=p(-.89,.26,.35).normalized()
    turned('Question horn',p(12,4),[(6,-9),(8,2),(12,20),(19,29),(25,34),(26,38)],'gold',tube,22)
    disc('Lip',p(12,4)+tube*38,26.8,4,'copper',tube)
    disc('Throat',p(12,4)+tube*40,23.5,2,'ink',tube)
    wire('Bent return',[p(13,4),p(23,4),p(31,-1),p(31,-9),p(22,-15),p(12,-15)],4,'brass')
    a=trim(p(9,-13,21),52,20)
    etch(a,'ASK',11)
    for key,last in [('askPeer','20'),('askGate','1')]:
        section('Request target · '+last,key,False)
        panel('Question',a+F*2,(39,20,2),'ink')
        etch(a+F*3.3,last+'?',12,'lamp')


def skiff():
    # The original Quay keel sits low in the water. Fit upper planking,
    # coaming, cabin, signal mast and the returning addressed letter to it.
    plate('Topsides',p(0,0),[(-36,-9),(31,-9),(51,7),(9,4),(-52,7)],7,'teal',2)
    wire('Gunwale',[p(-51,8,4),p(-30,6,4),p(24,6,4),p(52,8,4)],2,'gold')
    panel('Cabin',p(-13,15),(34,20,14),'elm',2)
    for k in SIDES:
        panel('Window',p(-13+k*7,16,8),(9,9,3),'glass')
    panel('Cabin roof',p(-13,25),(40,6,19),'copper',2)
    rod('Mast',p(11,4),p(11,43),2.5,'gold')
    plate('Whistle',p(11,8,1),[(3,1),(31,1),(3,34)],3,'vellum')
    for i in range(5):
        stud(p(i*13-26,-1,4),1.7)
    section('One reply for the sender','answer',False)
    icon_mail(p(-10,19,14),33)
    plate('Inward',p(16,14,9),[(-11,0),(-2,-7),(-2,-3),(15,-3),(15,3),(-2,3),(-2,7)],3,'amber')


def shutters():
    for k in SIDES:
        rod('Pivot shaft',p(32*k,-38),p(32*k,41),2.6,'steel')
        chain(p(k*25,39),32,4)
    for j,text in enumerate(('0806','0800','86DD')):
        a=p(0,24-j*24)
        panel('Louvre '+text,a,(61,23,8),'ink',2)
        panel('Lip',a+p(0,-10,4),(57,2.5,2),'brass')
        etch(a+F*4.4,text,11)
        for k in SIDES:
            hinge(a+p(k*32,0,4),4)
    for key,h in [('arp',24),('ipv4',0)]:
        section('Current EtherType · '+key,key,False)
        pointers(p(0,h,10),26,'lamp')


def chart():
    for k in SIDES:
        rod('Chart clip',p(k*27,22),p(k*27,43,-22),2.6,'brass')
    scroll(O,78,48)
    etch(p(-20,10,2),'NS',10,'night',stroke=.18)
    etch(p(20,-10,2),'NA',10,'night',stroke=.18)
    for k in SIDES:
        q=p(0,k*10,3)
        a=q-k*X*4
        b=a+k*X*22
        rod('Arrow',a,b,1.6,'teal')
        rod('Head',b-X*k*5,b+X*k*2,4,'teal',end=.3)
        if k>0:
            for y in (-5,0,5):
                disc('Group',b+p(10,y,1),2,2,'felt',n=8)
        else:
            disc('One host',b-X*10,3.3,2,'felt',n=8)


def clasp():
    foot(O,42,28)
    box('Archive shelf',Z*8,(71,44,15),'elm',3)
    for i in range(3):
        a=Z*(19+i*11)
        box('Binder',a,(67,41,10),'felt' if i==1 else 'teal',2)
        box('Gatherings',a-Y*2,(62,40,6),'vellum',1)
        for k in SIDES:
            box('Corner',a+X*27*k-Y*18,(8,9,11),'brass',2)
    a=Z*34-Y*25
    panel('Leather strap',a,(19,46,6),'elm')
    hinge(a+F*4,13)
    rod('Hasp',a+p(0,0,9),a+p(21,0,9),3,'gold')
    for key,value in [('oldPeer','0B'),('oldGate','01')]:
        section('Earlier mapping · '+value,key,False)
        panel('Archive tab',a+p(-14,24,6),(56,17,4),'ink')
        etch(a+p(-14,24,8.4),'OLD '+value,8.3)
    section('Usable sender record · peer','cachePeer',False)
    lamp(a+p(20,0,12),5)
    section('Usable sender record · gateway','cacheGate',False)
    lamp(a+p(20,0,12),5,'amber')


pieces={
    42:(deck(1076,476),slate,'Sender cache, final IP and MAC octets. The host at the far end can learn the sender before this slate has any entry.'),
    43:(wall(316,287,212),buoy,'Ringing brass cowl on the original float. Two ripples only when an ARP broadcast was observed on this trial.'),
    44:(wall(552,329,25),envelope,'Split forwarding sleeve fitted around the press’s existing seal. IP and MAC windows show their final octets independently.'),
    45:(wall(952,134,360),gate_seal,'Wax seal under the gated arch. The GW die shows 01 only when the data envelope names the gateway MAC.'),
    46:(deck(69,472),card_stand,'Turned route-card holder on the pier. ON for the supplied on-link decision or VIA for a supplied gateway.'),
    47:(seat(1052,32,91),hourglass,'Glass on the capstan. Falling sand while listening, a crossed upper chamber only after timeout.'),
    48:(wall(552,271,26),roller,'The job roller fits the upper press. Only a verified Courier Escort receipt shows gateway MAC suffix 01 at A3.'),
    49:(wall(142,91,358),pennant,'Forked silk on the peer roof. The local route card unfurls the last IPv4 octet.'),
    50:(wall(501,132,87),horn,'Flared request horn. The last octet of the observed target protocol address replaces ASK.'),
    51:(wall(937,299,243),skiff,'Reply launch seated on the moored keel. Only an observed reply brings the return letter.'),
    52:(wall(1108,168,24),shutters,'Three hinged EtherType leaves. Pointers follow the observed ARP or IPv4 frame. 86DD belongs to the separate IPv6 exhibit.'),
    53:(wall(789,190,61),chart,'Two-way IPv6 chart. The solicitation calls a group. This fixture’s advertisement goes to one host.'),
    54:(seat(619,76,253),clasp,'Fitted strap for the tide-book archive. A lens seats with a usable entry. The OLD tab shows a prior MAC suffix separately.'),
}


# Dyers ---------------------------------------------------------------

def swatch(at, n, r):
    if n==10:
        disc('Sun',at,r*.54,2,'amber',n=12)
        for i in range(8):
            t=tau*i/8
            rod('Ray',at+rim(t,r*.69),at+rim(t,r),1.1,'amber')
    else:
        panel('Diamond',at,(r*1.36,r*1.36,2.4),'glass',.7,pi/4)


def keyring():
    # The two bows sit over the corresponding hooks on the spare rack.
    panel('Keeper backing',p(0,-21,-5),(80,72,5),'elm')
    arc('Double ring',p(0,13),26,2.5,'gold',-.45,pi+.45)
    for k,n in ((-1,10),(1,20)):
        a=X*k*20
        disc('Bow',a,19,7,'gold',n=16)
        disc('Enamel number',a+F*4,16,4,'ink',n=16)
        arc('Chased rim',a+F*6,16,1,'brass')
        etch(a+F*6.4,str(n),12)
        rod('Shank',a-U*15,a-U*44,4,'gold')
        panel('Ward',a+p(5,-42,1),(16,7,8),'brass',2)
        for j in range(1 if n==10 else 2):
            panel('Cut',a+p(10,-33+5*j,2),(8,4,7),'gold')
        stud(a+p(0,13,6),1.6)


def jack():
    a=p(0,0)
    panel('Phone module',a,(68,69,14),'iron',4)
    panel('Enamel shoulder',F*6,(62,63,7),'jade',3)
    panel('Recess',p(0,-11,10),(45,26,6),'night',2)
    panel('Keeper',p(0,-23,12),(17,8,5),'night')
    for i in range(6):
        panel('Contact',p((i-2.5)*5,-8,14),(2.6,13,2),'gold')
    panel('Voice plaque',p(0,15,11),(53,20,3),'ink')
    etch(p(0,15,13),'V 20',10)
    for k in SIDES:
        stud(p(25*k,-23,10),2.5)
    wire('Handset line',[p(8,-19,17),p(14,-32,17),p(29,-43,15),p(27,-54,11),p(33,-58,8),p(38,-61,8)],2.8,'coal')
    for h in range(3):
        disc('Boot rib',p(9+1.8*h,-20-h*4,17),4,2,'brass',p(2,-5).normalized(),10)


def socket():
    # Fits the shoulder of the right jack. Leave the three contacts
    # and the independently moving plug untouched below this housing.
    panel('Sliding cover',O,(48,33,9),'brass',3)
    panel('Recessed lid',F*4,(43,28,5),'ink',2)
    for k in SIDES:
        panel('Guide',p(22*k,-7,5),(4,40,7),'copper')
        stud(p(k*21,11,8),2)
    for k,n in [('original',20),('swapped',10)]:
        section('Office socket · '+str(n),k,k=='original')
        etch(F*7,str(n),15)
    section('Plug seated','office',False)
    lamp(p(18,12,10),2.4,'amber')


def selector():
    # A selector is a setting. Its needle moves without sending a letter.
    rod('Stem',U*14,U*52,5,'iron',n=12)
    panel('Cap',U*37,(21,8,10),'brass')
    disc('Governor',O,34,11,'teal',n=24)
    arc('Bronze rim',F*6,31,2,'gold')
    disc('Dial',F*6,28,3,'night',n=24)
    for k in SIDES:
        etch(p(13*k,10,8),'10' if k<0 else '20',10)
        for j in range(3):
            rod('Index',p((10+j*4)*k,-1,8),p((10+j*4)*k,2,8),.8,'brass')
    b=p(0,-15,10)
    hinge(b,7)
    for key,k in [('selectedTen',-1),('selectedTwenty',1)]:
        section('Lead · '+key,key,k<0)
        rod('Needle',b+F*2,p(14*k,0,12),2.8,'lamp',end=1)


def screen():
    foot(O,71,29)
    for k in SIDES:
        a=k*X*46
        box('Shoe',a+Z*4,(27,36,8),'brass',3)
        rod('Stop',a+Z*5,a+Z*54,5,'iron')
    q=Z*44
    panel('Screen',q,(136,66,10),'teal',4)
    panel('Register lip',q+F*4,(132,62,5),'gold',2)
    panel('Screen glass',q+F*6,(128,58,3),'night',1)
    etch(q+p(0,18,8),'EAST',11,'glass')
    for k,name in ((-1,'DESK'),(1,'OFFICE')):
        etch(q+p(31*k,2,8),name,9)
        stud(q+p(k*56,18,9))
    section('No sample','unstamped')
    for k in SIDES:
        etch(q+p(k*31,-16,8.2),'-',14)
    for name,k in [('Desk',-1),('Office',1)]:
        for key,value in [('east','1'),('dry','0')]:
            section(name+' · '+value,key+name,False)
            etch(q+p(k*31,-16,8.2),value,14,'amber' if value=='1' else 'ivory')


def vat():
    # A small, portable vat takes the working jack's swatch. The large
    # fixed vats retain the independent desk and office assignments.
    foot(O,39,29)
    for k in SIDES:
        box('Caster',k*X*17+Z*5,(15,30,10),'elm',3)
    turned('Copper tub',Z*8,[(21,0),(27,5),(30,30),(32,36),(30,40),(25,39),(23,16)],'copper',n=20)
    for i,z in enumerate((15,37,46)):
        disc('Band',Z*z,28+i*2.6,4,'brass' if i<2 else 'gold',Z)
    for k in SIDES:
        arc('Handle',X*k*30+Z*36,7,2,'gold',steps=14)
    a=Z*29-Y*29
    panel('Keeper',a,(50,22,5),'ink')
    rod('Stirring spoon',Z*38,Z*78+X*19,2.5,'oak',end=4)
    for key,n in [('selectedTen',10),('selectedTwenty',20)]:
        section('Test vat · '+str(n),key,n==10)
        disc('Dye',Z*49,27,3,'amber' if n==10 else 'glass',Z)
        swatch(a+p(-14,0,4),n,7)
        etch(a+p(6,0,3),str(n),12)


def shoe():
    # Workstation strain relief above the west desk.
    plate('Shoe',O,[(-23,-16),(23,-16),(23,9),(17,16),(-18,16),(-23,10)],11,'coal',2)
    for k in SIDES:
        panel('Steel cheek',p(k*20,-5,6),(6,28,8),'steel')
        stud(p(k*20,4,11))
    panel('Data port',F*6,(31,24,3),'teal')
    etch(F*8,'PC',12)
    for k in SIDES:
        panel('Heel',p(k*9,-14,9),(12,4,2),'brass')
    section('Lead at desk','desk')
    lamp(p(13,9,10),2.6,'amber')


def cradle():
    a=O
    panel('Phone foot',a,(94,45,16),'iron',4)
    panel('Bakelite housing',F*6,(88,42,12),'teal',5)
    for k in SIDES:
        q=p(k*31,13,12)
        panel('Hook',q,(19,25,12),'brass',4)
        disc('Receiver',q+F*9,12,10,'coal',n=16)
        arc('Receiver lip',q+F*14,10,1.6,'gold')
    wire('Handset',[p(-31,13,23),p(-26,22,22),p(-20,24,22),p(19,24,22),p(26,22,22),p(31,13,23)],5,'coal')
    disc('Rotary',F*12,16,4,'brass',n=18)
    for i in range(9):
        disc('Finger hole',F*14+rim(i*tau/9,12),2.8,2,'ink',n=7)
    disc('Dial field',F*15,7,4,'vellum')
    panel('Pass-through',p(26,-9,14),(29,13,4),'ink')
    etch(p(26,-9,16.4),'10',8.5)
    for k in SIDES:
        panel('Receiver shelf',p(36*k,-22),(13,9,20),'elm')


def partition():
    # Board between the two irons, with a separate slot for each strand.
    for k in SIDES:
        a=X*k*14
        panel('Shutter stile',a,(8,83,10),'iron')
        rod('Piping',a+p(0,-39,6),a+p(0,39,6),1.9,'brass')
        for h in SIDES:
            hinge(a+U*h*37+F*6,5)
    panel('Barrier',O,(26,64,8),'ink',2)
    for j in range(6):
        panel('Laminated divider',p(0,j*10-25,4),(18,7,4),'patina' if j%2 else 'brass')
    for key,k in [('selectedTen',-1),('selectedTwenty',1)]:
        section('District to the selected jack · '+key,key,k<0)
        swatch(p(0,k*20,9),10 if k<0 else 20,10)


def index():
    rod('Weaver bar',-X*68+U*32,X*68+U*32,4,'brass')
    for k in SIDES:
        rod('Brace',p(k*62,32),p(k*62,20,-18),3,'copper')
        stud(p(k*62,32,4),4)
        a=k*X*30
        plate('Sample cloth',a,[(-23,-28),(0,-18),(23,-28),(23,27),(-23,27)],4,'ink' if k>0 else 'felt')
        for j in SIDES:
            panel('Stitched loop',a+p(j*15,28,2),(7,17,6),'gold')
        swatch(a+p(0,11,4),10 if k<0 else 20,10)
        etch(a+p(0,-8,4),'10' if k<0 else '20',12)


def semaphore():
    panel('Saddle',-U*29,(27,19,17),'iron',3)
    rod('Mast',-U*34,U*34,4,'gold')
    a=U*22
    disc('Roundel',a,17,7,'coal',n=14)
    arc('Trim',a+F*4,15,1.6,'brass')
    swatch(a+F*4,20,10)
    hinge(F*5,8)
    for flag,h in [('unstamped',-25),('eastDesk',26),('dryDesk',-8)]:
        section('Desk tap · '+flag,flag,flag=='unstamped')
        rod('Signal arm',F*8,p(31,h,8),3.6,'brass')
        plate('Banner',p(32,h,8),[(0,-8),(19,-7),(13,0),(19,7),(0,8)],3,
              'amber' if flag=='eastDesk' else 'iron')


def ledger():
    foot(O,60,27)
    box('Foot',Z*4,(99,31,8),'elm',2.4)
    a=Z*36
    for k in SIDES:
        q=a+X*k*26
        panel('Cover',q,(54,54,8),'felt',2)
        panel('Page block',q+F*4,(49,48,5),'vellum',1.7)
        etch(q+p(0,11,7),'D' if k<0 else 'O',11,'ink',stroke=.17)
        for j in SIDES:
            stud(q+p(k*20,j*19,7),1.3,'brass')
    rod('Spine',a-U*25+F*7,a+U*25+F*7,2,'gold')
    for key,values in [('original',('10','20')),('swapped',('20','10'))]:
        section('West page · '+key,key,key=='original')
        for k,n in zip(SIDES,values):
            etch(a+p(k*26,-10,7),n,15,'night',stroke=.18)
    section('Filed swatch','swatch',False)
    disc('Wax',a+F*11,10,5,'seal',n=12)
    swatch(a+F*14,20,5)


pieces.update({
    55:(wall(933,248,113),keyring,'Two engraved bows over the west spare hooks. Independent 10 and 20 cuts.'),
    56:(wall(1014,262,102),jack,'Separate phone module. Its V 20 identifies the configured voice service on the split demonstration bench.'),
    57:(wall(773,242,5),socket,'Right-hand spare cover follows the fitted office assignment. Only the seated plug lights its lens.'),
    58:(wall(554,247,29),selector,'Pointer on the configured access number under the west sign. Works before any send.'),
    59:(deck(1074,474),screen,'East link counters. The idle dash, a measured zero and one copy have distinct shapes.'),
    60:(deck(674,472),vat,'Dyer’s portable test vat. Sun or diamond and number follow the plugged jack.'),
    61:(wall(335,242,5),shoe,'Cable shoe at the workstation. Its tiny collar catches the light only when this desk holds the lead.'),
    62:(wall(1036,327,95),cradle,'Rotary handset under the spare rack. Data 10 at the phone pass-through is separate from the changing west exercise.'),
    63:(wall(554,327,30),partition,'Paired iron guides partition the strands between the vats. A raised sun or diamond follows the selector.'),
    64:(wall(159,208,146),index,'Two sample lengths on the bolt rack. Ten is always a sun, twenty a diamond.'),
    65:(wall(817,167,105),semaphore,'Diamond semaphore over the desk tap. A raised amber arm requires an observed copy on the east desk link.'),
    66:(deck(424,474),ledger,'West desk and office numbers in the membership book. The central impression marks a filed swatch.'),
})


# Tagbridge -----------------------------------------------------------

def press():
    # The die can be inspected from either side on the Volume II bench.
    # A double yoke, four heels and the through shaft support the rollers.
    a=p(0,-38)
    box('Cast bed',a,(139,49,12),'iron',3.4)
    box('Wear plate',a+Z*7,(132,46,5),'brass',2)
    for k in SIDES:
        for side in SIDES:
            b=a+X*k*52+Y*side*16
            box('Pin foot',b-Z*7,(22,17,8),'coal',2)
            turned('Column',b,[(8,7),(9,12),(5,16),(4,60),(6,65),(6,70)],'gold',Z,n=12)
            for z in (21,57):
                disc('Collar',b+Z*z,6,5,'ink',Z,n=12)
        b=a+X*k*52
        box('Yoke',b+Z*66,(20,48,14),'teal',3)
        disc('Yoke cap',b+Z*66-Y*24,7,6,'copper',Y,n=12)
        stud(b+Z*66-Y*28,4,'gold',-Y)
    box('Spring housing',a+Z*65,(97,42,17),'teal',3)
    for z in (24,48):
        b=a+Z*z
        disc('Roller',b,11,90,'steel',X)
        disc('Spindle',b,4.3,135,'brass',X,n=12)
        for k in SIDES:
            disc('Bearing',b+X*k*46,13,7,'copper',X)
    rod('Lever',a+p(49,46,12),a+p(79,74,12),3,'brass')
    disc('Rosewood pommel',a+p(79,74,12),8,13,'seal')
    wheel(a+p(-59,36,45),18,8)
    hinge(a+p(53,38,42),11)
    q=p(0,16,59)
    panel('Nameplate',q,(81,20,5),'ink')
    etch(q+F*3,'802 1Q',11)
    disc('Decimal point',q+p(6,-5,3),1.6,1.7,'ivory',n=8)
    q=p(0,-11,47)
    panel('Tag throat',q,(82,24,6),'coal',1.6)
    for k in SIDES:
        panel('Ticket guide',q+p(38*k,0,4),(6,27,9),'gold')
    for i in range(4):
        panel('Octet slot',q+p((i-1.5)*16,0,3),(12,14,2),'iron')
    for key,word in [('ten','00 0A'),('twenty','00 14')]:
        section('Current tag control · '+word,key,False)
        panel('Pressed brass',q+F*5,(68,20,3),'vellum')
        etch(q+F*7,word,12,'ink',stroke=.18)


def stencil():
    for k in SIDES:
        chain(p(60*k,32),44,5)
        rod('Side rail',p(k*66,-30),p(k*66,34),2.5,'gold')
    panel('Stencil back',O,(134,60,8),'iron',2.7)
    for k,name in ((1,'W'),(-1,'E')):
        a=p(0,k*13,5)
        panel('Stencil window',a,(122,23,4),'ink',1.4)
        etch(a+p(-47,0,2.4),name,12,'amber')
        for i in range(3):
            panel('Closed slot',a+p(-16+i*29,0,3),(24,16,3),'teal')
            etch(a+p(-16+i*29,0,4.7),'?',9,'steel')
    for side,k in [('west',1),('east',-1)]:
        for key,values in [('Set',['10','20','99']),('Cut',['10','-','99'])]:
            section(side+' · permitted '+key,side+key,False)
            for i,v in enumerate(values):
                a=p(-16+i*29,k*13,12)
                panel('Punched slot',a,(25,18,2),'night')
                etch(a+F*1.4,v,11)


def plaque():
    for k in SIDES:
        chain(p(48*k,31),44,5)
        rod('Stay',p(47*k,-33),p(47*k,33),3,'brass')
    plate('Tablet',O,[(-58,-27),(-48,-35),(48,-35),(58,-27),(58,27),(48,35),(-48,35),(-58,27)],8,'gold',2)
    panel('Native ground',F*4,(108,60,4),'ink',2)
    etch(p(0,15,6.5),'NATIVE',12,'amber')
    for k,name in ((-1,'W'),(1,'E')):
        etch(p(k*25-13,-10,7),name,11)
        panel('Blind',p(k*25+9,-10,7),(28,20,3),'teal')
        stud(p(k*47,16,7))
    for key,k,n in [('west99',-1,'99'),('east99',1,'99'),('east10',1,'10')]:
        section('Native · '+key,key,False)
        etch(p(k*25+9,-10,9),n,11)


def drum():
    # Fixed width, most significant bit to the left, grouped in fours.
    for k in SIDES:
        panel('End cap',p(75*k,1),(14,44,21),'teal',2)
        rod('Suspension rod',p(75*k,12),p(75*k,43,-22),4,'brass')
        hinge(p(75*k,0,12),7)
    disc('Twelve-place drum',O,18,137,'coal',X,n=16)
    for i in range(12):
        q=X*((i-5.5)*10.7)
        disc('Decade sleeve',q,18.6,9.5,'iron',X,n=14)
        if i in (4,8):
            disc('Nibble divider',q-X*5.35,19,2,'gold',X,n=14)
    panel('Window',p(0,0,19),(134,33,2),'night')
    etch(p(0,9,20.3),'VID',9,'glass')
    for key,n in [('ten',10),('twenty',20)]:
        section('Tag present · '+str(n),key,False)
        for i,b in enumerate(format(n,'012b')):
            etch(p((i-5.5)*10.7,-6,21),b,10,'lamp' if b=='1' else 'ivory',wide=.59)


def loom():
    # Practice has no route into a scored spindle.
    panel('Back plate',O,(84,49,10),'elm',2)
    for k in SIDES:
        a=p(0,k*21,6)
        disc('Warp beam',a,6,103,'copper',X,n=14)
        for j in SIDES:
            disc('End cheek',a+j*X*43,9,6,'brass',X,n=12)
            stud(a+p(j*42,0,7),3)
        rod('Cheek',p(k*38,27),p(k*38,-27),3,'brass')
    for i in range(9):
        a=p((i-4)*8,0,9)
        rod('Warp',a-U*22,a+U*22,1.5,'glass' if i%2 else 'vellum')
    plate('Shuttle',F*11,[(-42,0),(-29,-10),(28,-10),(43,0),(30,10),(-30,10)],5,'teal',1.8)
    etch(F*14,'P',13)
    for k in SIDES:
        wire('Herringbone',[p(k*28,0,15),p(k*22,5,15),p(k*16,0,15)],1.4,'gold')


def carriage():
    panel('Saddle',p(0,-17),(62,15,14),'iron',2.2)
    for k in SIDES:
        a=p(k*19,-21,8)
        disc('Running wheel',a,10,6,'copper',n=16)
        stud(a+F*4,4)
    disc('Tube',O,25,28,'brass')
    disc('Enamel ring',F*14,23,5,'ink')
    disc('Glass',F*17,19,4,'jade')
    arc('Reflection',F*19,15,1.6,'ivory',.23*pi,.74*pi,steps=10)
    for key,k in [('westOnly',-1),('east',1)]:
        section('Read the lens · '+key,key,False)
        disc('Aperture',p(k*8,-2,21),9,3,'coal')
        stud(p(k*8-2,1,23),3,'lamp')


def gate():
    for k in SIDES:
        a=p(k*27,0)
        panel('Guide',a,(10,61,13),'teal',2)
        hinge(a+p(0,15,8),6)
    panel('Lintel',U*23,(72,13,16),'copper',2)
    for i in range(5):
        b=p((i-2)*10,15,3)
        rod('Tooth',b,b-U*10,2.7,'gold',end=.4)
    panel('Threshold',-U*24,(70,10,21),'brass')
    for key,name in [('stoppedWest','W'),('stoppedEast','E')]:
        section('No admission · '+key,key,False)
        for i in range(5):
            rod('Gate',p((i-2)*10,18),p((i-2)*10,-23),2.5,'steel')
        disc('Denied',p(0,-3,7),16,5,'seal',n=8)
        etch(p(0,-3,10),name,14)
    section('East plain copy','admitted',False)
    icon_mail(p(0,-6,5),31)


def fork():
    a=p(0,-23)
    hinge(a,8)
    rod('Stem',a,p(0,-7),3.8,'gold')
    for k in SIDES:
        b=p(17*k,15)
        wire('Tine',[p(0,-7),p(k*15,3),b],3,'brass')
        panel('Insulator',b,(20,17,9),'ink',2)
        stud(b+F*5,3,'steel')
    section('An untagged span copy in this fixture','plain',False)
    a=trim(O,40,20)
    etch(a,'99',12,'lamp')


def flag():
    rod('Pole',-U*33,U*31,3,'brass')
    panel('Socket',-U*32,(17,11,12),'teal')
    disc('Cap',U*30,6,8,'gold')
    disc('Await readings',O,12,6,'iron')
    etch(F*3.5,'?',11)
    for key,word,cloth in [('mismatch','!', 'seal'),('agree','=', 'teal')]:
        section('Read both · '+key,key,False)
        plate('Signal cloth',F*7,[(-8,-13),(37,-11),(29,2),(41,16),(-8,19)],4,cloth,1)
        if word=='!':
            rod('Mark',p(12,12,10),p(12,1,10),2,'ivory')
            stud(p(12,-5,10),2.4,'ivory')
        else:
            for k in SIDES:
                rod('Bar',p(4,3+k*4,10),p(21,3+k*4,10),1.7,'ivory')


def landing():
    panel('Receiving bed',O,(97,32,12),'iron',1.5)
    for i in range(6):
        a=p(i*15-37.5,0,5)
        disc('Receiving roller',a,6.5,32,'steel' if i%2 else 'brass',U,n=12)
    for k in SIDES:
        panel('Fence',p(0,16*k,8),(103,6,8),'copper',2)
        for j in SIDES:
            stud(p(j*43,k*16,13),2)
    for key,word in [('deskCopy','DESK'),('officeCopy','OFFICE'),('registryCopy','REG')]:
        section('Access egress · '+word,key,False)
        panel('Plain paper',F*13,(83,24,2),'ivory')
        etch(F*15,word,11,'night',stroke=.18)


def ruler():
    q=O
    panel('Ruler back',q,(118,33,10),'teal',2)
    panel('Steel rule',q+F*5,(111,29,4),'gold')
    for i in range(17):
        panel('Division',q+p((i-8)*6.2,10,7.5),(1.6,10 if i%4==0 else 5,1),'ink',.2)
    panel('Measure',q+p(0,-4,8),(69,19,3),'ink')
    for k in SIDES:
        stud(q+p(48*k,-5,8),3,'copper')
    for key,text in [('plusFour','+4'),('sameSize','0')]:
        section('Octets added · '+text,key,False)
        etch(q+p(0,-4,10),text,12)


def rewriter():
    panel('Gear case',O,(112,38,14),'teal',2.5)
    for k in SIDES:
        wheel(p(k*36,0,10),16,8)
    q=trim(F*7,50,22)
    etch(q,'FCS',10)
    section('Span FCS differs from ingress','revised',False)
    for k in SIDES:
        lamp(p(k*36,0,16),5,'amber')


def tpid():
    rod('Shoulder',p(-24,0,-3),p(-45,0,-3),4,'brass')
    panel('Type die',O,(62,49,11),'brass',3)
    panel('Black enamel',F*4,(57,44,6),'ink')
    etch(p(0,10,8),'TPID',10)
    panel('Inset',p(0,-9,8),(50,17,3),'teal')
    section('Observed C-tag','tagged',False)
    etch(p(0,-9,10),'8100',11)


def punch():
    foot(O,42,25)
    box('Ticket bed',Z*5,(67,42,10),'teal',3)
    box('Anvil',Z*11,(55,36,5),'brass')
    a=Z*33+Y*11
    beam('Backstay',Z*5+Y*13,a,13,13,'iron')
    hinge(a,9)
    beam('Lever',a-X*3,a+p(30,2,1),7,7,'gold')
    disc('Oak grip',a+p(34,2,2),5,20,'elm',X,n=12)
    for k in SIDES:
        rod('Punch',a+X*k*9,a+X*k*9-U*15,3,'steel')
    panel('Control slip',Z*21-Y*17,(46,24,3),'vellum')
    etch(Z*21-Y*17+F*2,'10',12,'night',stroke=.18)
    section('Paired comparison observed','paired',False)
    for k in SIDES:
        disc('Punch hole',Z*21-Y*17+p(16*k,0,3),3.4,2,'night',n=9)


pieces.update({
    67:(wall(588,128,34),press,'Four-column 802.1Q press over the span. The die prints the two TCI bytes only on a tagged crossing. Bench pivot at the drive axis.'),
    68:(wall(163,208,86),stencil,'West and east slots open separately. The middle cut signifies 20 is absent from that observed allowed list.'),
    69:(wall(978,202,84),plaque,'A suspended pair of native settings. Closed ends withhold their values.'),
    70:(wall(588,300,67),drum,'Twelve individually sleeved VID bits on the span. No digits without a tag.'),
    71:(wall(1066,115,107),loom,'Threaded prediction loom under Practice P. Its shuttle carries no scored crossing result.'),
    72:(wall(470,139,24),carriage,'Roller-mounted endoscope on the lift. It sights West on that reading alone, East on the east reading.'),
    73:(wall(709,136,37),gate,'A dropping gate names W or E at the observed refusal. Only a recorded access copy bears a letter.'),
    74:(wall(738,302,40),fork,'Native fork between the tap and the east stencil. It shows 99 only on the untagged registry example.'),
    75:(wall(1073,215,70),flag,'Question until both native plates are read, then two matching bars or a forked warning pennant.'),
    76:(wall(968,280,57),landing,'Receiving rollers over the access landing. A plain ticket names the actual east link.'),
    77:(wall(344,347,0),ruler,'Seventeen ticks in four divisions. Only an observed span copy has an octet difference from ingress.'),
    78:(wall(832,347,0),rewriter,'Twin change wheels under the east stencil. Their lights compare span FCS with access ingress FCS.'),
    79:(wall(455,302,26),tpid,'Tag type die on the inner cheek of West. Exposes 8100 only while the span carries a tag.'),
    80:(deck(339,471),punch,'Control ticket reads 10. Both holes appear only when the omitted 20 and still-allowed 10 trials supply a comparison.'),
})
