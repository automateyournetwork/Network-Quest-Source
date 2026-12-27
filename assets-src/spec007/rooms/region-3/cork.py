# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""W10. The oak parliament and the seat nobody wanted. CC BY 4.0 artwork."""
from carving import *


def theatre():
    frame('distant_wood')
    block('Haze',(0,18,-2),(38,1,28),col('Spring haze','cad595',.04,.32))
    for i in range(44):
        x=ran(-16,16)
        y=ran(15,17)
        p=at(x,ran(50,200),y)
        line('Slender stem',p+Z*4,p-Z*6,ran(.11,.39),pick([moss,fern,cedar]),7)
        for j in range(3):
            ball('Oak grove',p+X*(j-1)*.93+Z*ran(.1,1.47),(1.34,.73,.94),pick(canopy[1:]),6)
    frame('gallery')
    for j in range(4):
        y,z=3.12+1.27*j,.26+j*.53
        w=7.44+j*.4
        for i in range(-9,10):
            x=w*i/9
            if (j>=2 and abs(x)>6.4) or x>6.09: continue
            shift=1.066*abs(x/w)**2
            p=V((x,y-shift,z))
            block('Cork row',p,(w/8.7,1.37,.51),pick(planks),.048,(0,0,-.37*x/w))
            block('Brass lip',p-Y*.671+Z*.128,(w/8,.05,.072),gold,0,(0,0,-.37*x/w))
            if j>1 and (abs(x)<3.8 or j==3):
                block('Bench back',p+Y*.458+Z*.42,(w/9.4,.19,.74),pine,.044)
                block('Seat cushion',p+Z*.263,(w/9.4,.79,.136),wine,.046)
                ball('Stud',p+Z*.624+Y*.342,.042,gold,6)
    for s in sides:
        for j in range(6):
            p=at(s*(3.24+2.22*j),264,7.55)
            barrel('Oak colonnade',p+Z*2.916,.299,5.86,root,n=11)
            for i in range(6):
                a=-1.25+.5*i
                barrel('Reed',p+X*.299*sin(a)-Y*.299*cos(a)+Z*2.766,.052,5.347,cedar,n=6)
            for u in (1.279,1.409,3.58,3.91):
                barrel('Ferrule',p+Z*u,.426,.129,gold if u>1.4 else brass,n=11)
            arc('Vault',p+X*s*1.11+Z*3.63,1.147,.119,brass,0,pi,u=X,v=Z,n=18)
            if j%2:
                blade(p+X*1.11*s+Z*3.876,-U*1.677,.603,wine)
                seal(p+X*1.11*s+Z*3,.283,pine)
            else:
                lantern(p+X*1.11*s+Z*3.219,.848)
                line('Cord',p+X*1.11*s+Z*3.467,p+X*1.11*s+Z*4.72,.031,wood)
            vine(p+Z*4.61,p+X*s*2.22+Z*4.61,.543)
    for s in sides:
        frame('balcony_'+('left' if s<0 else 'right'))
        for j in range(5):
            x=s*(10.235+j*1.414)
            p=V((x,2.57,0))
            barrel('Turned pier',p+Z*3,.577,6.68,pine,n=11,end=.418)
            for i in range(7):
                a=i*.947
                r=.535-.019*i
                barrel('Wound bands',p+Z*(.159+a),r+.113,.091,gold if i%2 else brass,n=11)
                blade(p-Y*r+Z*(.209+a),Z*.646,.249,moss)
            for k in range(3):
                tuft(p+Z*(4.715+ran(-.12,.94)),1.38,canopy[1:])
            seal(p-Y*.621+Z*2.49,.364,wine)
            for i in [-1,0,1]:tuft(p-Y*1.09+X*i*.423,1.35)
            if j%2==0:lantern(p-Y*.645+Z*3.434)
    for s in sides:
        p=at(s*2.37,14,5.275)
        vine(p,p+X*s*7.29,.834,bark)
        for i in range(7):
            q=p+X*s*(.41+i)-U*(.75*sin((i+.41)*.436)+.115)
            if i==5: continue
            blade(q,-U*(.337+.47*(i%2)),.256,gleam if i%2 else wine)
            if i%2:seal(q-U*.334,.114,wine)
    floor('cork')
    frame('curved_courses')
    for j in range(7):
        arc('Hearing ring',(0,2.64,.023),6.41+j*.877,.026,gold if j%2 else brass,
            pi,2*pi,u=X,v=Y,n=28,h=2.67+j*.393)


def throne():
    frame('oak_throne')
    for s in sides:
        x=s*1.244
        bed=at(x,216,6.323)
        # Two separate high uprights, tufted damask and carved acorn hoods.
        for i,(r,d,c) in enumerate([(1.079,.267,bark),(.952,.112,gold),(.858,.082,wine if s<0 else jade)]):
            q=bed+U*(1.119 if s<0 else .881)+F*(i*.154)
            ball('High back',q,(r,d,1.484),c,18,tilt)
        for i in range(11):
            a=i*pi/10
            ball('Brass stud',bed+X*.87*cos(a)+U*((1.19 if s<0 else .95)+1.37*sin(a))+F*.369,.062,gleam,7)
        block('Carved seat',bed+F*.487,(2.11,1.01,.38),cedar,.117)
        block('Plush seat',bed+F*.591+Z*.196,(1.932,.936,.354),wine if s<0 else aqua,.128)
        for k in sides:
            p=bed+X*k*.956+F*.872
            line('Armrest',p-Z*.12,p+Z*.763,.109,gold)
            ball('Acorn',p+Z*.886,(.177,.163,.281),wood,9)
            barrel('Acorn cap',p+Z*1.036,.21,.128,gold,end=.146)
            sweep('Arm rail',[p+Z*.579,p+Z*.66+Y*.53,p+Y*.733+Z*1.28],.097,wood)
        p=front(bed,0,1.666 if s<0 else 1.418,.536)
        carve(p,'DR' if s<0 else 'BDR',.367,gleam)
        q=card(front(bed,0,.911 if s<0 else .67,.656),1.764,.546,night)
        # The reader discloses the entire election in one action. Only its
        # last settled seats or the retained pair lift the name shutters.
        person='Bruno' if s<0 else 'R1'
        cue='designated' if s<0 else 'backup'
        frame('tablet_'+person,q,cue=cue,value=person,effect='reveal')
        carve(ZERO,person.upper(),.292,white)
        frame('empty_'+person,q,cue=cue,value=person,effect='retire')
        line('Empty slot',-X*.29,X*.29,.032,silver)
        frame('throne_side_'+('west' if s<0 else 'east'))
    p=at(.078,212,4.42)
    line('Succession rod',p-Z*.73,p+Z*.73,.079,bark)
    frame('promotion',p,cue='designated',value='Bruno',effect='turn',by=.948)
    # Only after the later expiries does the former reserve take the chair.
    line('Revolving key',ZERO,U*.551,.07,gold)
    blade(U*.324,U*.513,.152,gleam)
    seal(ZERO,.219)
    frame('council_packet',at(-1.51,330,.676),cue='sifted',value='true',effect='raise',by=.433)
    packet(ZERO,.948,wine)
    frame('painted_ribbon',at(2.511,261,.987),cue='sealed',value='true',effect='reveal')
    for s in sides:
        ball('Golden bow',(s*.184,0,0),(.235,.076,.136),gold,9)
        blade((.095*s,0,0),V((s*.261,0,-.583)),.107,gleam)
    ball('Knot',(0,-.112,0),.117,gleam,9)


def dragon():
    fit('dora-the-dr-dragon',True)
    for s in sides:
        line('Step stool',(s*.441,0,.058),(s*.316,0,.668),.079,bark)
    block('Dora’s chair',(0,0,.652),(1.157,.711,.191),gold,.05)
    sweep('Pennant tail',[(.16,0,.934),(.751,0,.753),(.88,0,1.409),(.851,0,2.688)],
          [.148,.101,.061,.033],scarlet,7)
    mesh('Priority pennant',[(.842,0,2.651),(.279,0,2.53),(.864,0,2.206)],[(0,1,2)],gold)
    for s in sides:
        v=V((s*.204,.17,1.222))
        for i in range(3):
            end=V((s*(1.089-i*.074),.05,1.241+i*.198))
            blade(v,end-v,.21,wine if i==0 else scarlet)
        ball('Toe',(.242*s,-.185,.825),(.231,.151,.115),apricot,9)
    ball('Bellows',(0,0,1.217),(.431,.341,.466),scarlet,13)
    ball('Gold breastplate',(0,-.297,1.213),(.29,.189,.324),apricot,10)
    for s in sides:
        line('Horn',(.268*s,0,2.046),(.416*s,0,2.565),.111,cream,7,.009)
        ball('Puffed cheek',(.346*s,-.127,1.79),(.283,.263,.282),scarlet,11)
    ball('Dragon',(0,-.086,1.983),(.506,.435,.449),scarlet,14)
    eyes((0,-.461,2.167),.209,.208,-.03)
    ball('Muzzle',(0,-.521,1.865),(.374,.179,.181),apricot,10)
    for s in sides:ball('Nostril',(s*.157,-.665,1.973),(.049,.042,.033),wine,8)
    smile((0,-.692,1.892),.16)
    line('Forearm',(-.211,-.14,1.369),(-.64,-.33,1.42),.118,scarlet,8)
    line('Baton',(-.627,-.3,1.366),(-1.079,-.361,2.219),.041,gold,6,.018)
    ball('Tip',(-1.08,-.361,2.219),.083,white,7)
    frame('conductors_pot',at(-3.359,292,1.405))
    barrel('Conductor’s pot',ZERO,.23,.45,jade,end=.336)
    for i in sides:
        line('Spare baton',(.066*i,0,.09),(.241*i,0,.585),.043,wood)
        ball('Spare tip',(.241*i,0,.585),.079,white,7)


def ram():
    fit('abraham-the-abr-ram',True)
    for i in range(24):
        a=tau*i/24
        ball('Fleece',(.81*cos(a),0,1.153+.557*sin(a)),.297,cream,8)
    ball('Fleece',(0,0,1.191),(.962,.65,.823),cream,13)
    for s in sides:
        for i in sides:
            q=V((s*.47,i*.267,.403))
            barrel('Leg',q,.134,.734,slate)
            ball('Hoof',q-Z*.287,(.177,.217,.119),coal,8)
        p=V((s*.777,-.529,2.32))
        pts=[]
        for j in range(24):
            a=j*.34+2.02
            pts.append(p+(X*s*cos(a)+U*sin(a))*(.469-.016*j))
        sweep('Ram horn',pts,[.126-.0046*j for j in range(24)],wood,7)
        for j in range(1,16,2):line('Horn cuff',pts[j],pts[j+1],.131-.0046*j,gold,8)
    ball('Basalt face',(0,-.509,1.82),(.654,.487,.769),slate,14)
    eyes((0,-.914,2.207),.243,.218)
    ball('Snout',(0,-.987,1.792),(.36,.165,.257),root,10)
    ball('Nose',(0,-1.153,1.851),(.18,.061,.103),coal,9)
    for i in [-1,0,1]:ball('Curl',(i*.244,-.698,2.503),.208,cream,9)

def stag():
    fit('zero-the-white-stag',True)
    ball('Kneeling stag',(-.214,0,.78),(1.015,.54,.642),pearl,14)
    sweep('Neck',[(.036,0,.653),(.445,0,1.193),(.665,0,1.862)],[.538,.356,.208],cream,12)
    for s in sides:
        sweep('Foreleg',[(.217,s*.242,.731),(.959,.39*s,.287),(.214,s*.367,.17)],.112,cream,7)
        ball('Hoof',(.215,.367*s,.109),(.219,.156,.113),slate,9)
    ball('Head',(.666,-.1,1.84),(.493,.309,.463),pearl,13)
    ball('Muzzle',(1.024,-.163,1.698),(.32,.198,.204),cream,11)
    ball('Nose',(1.283,-.218,1.762),.105,slate,8)
    eyes((.751,-.394,2.024),.111,.114,.024)
    blade((.414,0,1.987),V((-.55,0,.104)),.153,pearl)
    arc('Backbone arch',(.39,0,2.629),.648,.082,cream,u=X,v=U,h=.609,n=25)
    arc('Torc',(.39,0,2.629),.546,.028,gold,u=X,v=U,h=.498,n=25)
    for i in range(6):blade((.28-i*.053,-.381,1.481),U*(-.406)+X*.153,.139,pick([fern,moss]))

def fittings():
    fit('council-amphitheatre')
    for i in range(5):
        oval((0,0,.122+i*.219),.785-i*.077,.777-i*.071,.25,wood if i%2 else cedar,16)
        oval((0,0,.225+i*.219),.789-i*.077,.783-i*.071,.041,gold,16)
    for s in sides:
        block('Throne model',(s*.213,.023,1.364),(.29,.328,.479),wine if s<0 else jade,.068)
    fit('backups-empty-easel')
    for s in sides:line('Easel leg',(s*.669,0,.041),(s*.097,0,2.077),.078,wood)
    line('Crossbar',(-.784,0,.489),(.791,0,.489),.079,cedar)
    card((0,-.25,1.285),1.337,1.252,cream)
    for i in range(4):
        ball('Paint pot',((i-1.5)*.286,-.205,.492),(.125,.141,.132),[ink,jade,apricot,wine][i],9)
    fit('election-conch')
    p=V((-.191,-.156,.867))
    pts=[p+(X*cos(i*.277)+U*sin(i*.277))*(.031+i*.016) for i in range(44)]
    sweep('Fluted shell',pts,[.052+i*.005 for i in range(44)],cream,10)
    line('Conch opening',pts[-1],(.936,-.126,1.253),.236,peach,12,.498)
    barrel('Lip',(.956,-.134,1.274),.486,.104,gold,(.7,-.51,.569),16)
    barrel('Aperture',(1.009,-.179,1.322),.369,.118,wine,(.7,-.51,.569),16)
    for i in range(23,42,3):line('Shell markings',pts[i],pts[i+1],.058+i*.005,peach,9)
    seal((-.186,-.493,.923),.254)
    fit('brunos-late-gate')
    for s in sides:
        barrel('Gatepost',(s*.924,0,.68),.094,1.36,brass)
        ball('Finial',(s*.924,0,1.37),.15,gold,9)
        sweep('Horn',[(s*.35,.12,1.52),(s*.718,.12,1.637),(s*.929,.12,2.079)],[.152,.095,.011],cream,7)
    ball('Bison',(0,.128,1.33),(.669,.351,.757),wood,11)
    for j in range(4):ball('Pompadour',(-.38+.25*j,-.162,1.88),(.277,.276,.229),bark,9)
    eyes((0,-.213,1.594),.233,.155)
    ball('Muzzle',(0,-.275,1.289),(.357,.186,.22),peach,9)
    sweep('Velvet rope',[(-.924,-.424,1.261),(-.544,-.495,.936),(0,-.566,.86),(.544,-.495,.936),(.924,-.424,1.261)],.077,wine)
    fit('area-zero-torc')
    arc('Open ring',(0,0,1.186),1.194,.111,gold,-.989,4.13,u=X,v=U,n=32)
    for s in sides:seal((s*.71,-.34,.295),.175)
    fit('stub-flour-sifter')
    for j in range(3):
        barrel('Sieve',(0,0,.36+j*.33),.305+.052*j,.226,wood,end=.389+.049*j)
        barrel('Mesh',(0,0,.467+j*.33),.384+.049*j,.056,silver)
    fit('rams-boundary-loom')
    for s in sides:
        barrel('Loom end',(.923*s,0,.659),.076,1.318,cedar)
        barrel('Roller',(0,0,.652+s*.449),.102,2.019,wood,X)
    for i in range(13):
        x=-.866+.14*i
        line('Woven silk',(x,0,.24),(x,0,1.112),.041,jade if i%2 else cream)
    block('Shuttle',(0,-.099,.614),(1.674,.163,.174),gold,.045)
    fit('external-toll-ramp')
    for i in range(5):
        block('Step',(-1.039+.519*i,0,.118+.113*i),(.491,1.02,.218+.226*i),wood,.032)
        block('Gilt sill',(-1.039+.519*i,-.471,.204+.226*i),(.497,.144,.055),gold)
    fit('hollow-root-drain')
    for i,m in enumerate([root,bark,gold,coal]):
        oval((0,0,.189+.128*i),.514+.081*i if i!=3 else .559,.438,.29,m,12,1.04)
    for i in range(4):
        line('Diverted root',(-.73,.18+i*.073,.18),(-.21,-.207+.091*i,.642),.046,wood,6)
    fit('translators-paddle-press')
    for s in sides:
        line('Paddle',(.391*s,0,.099),(-.299*s,0,1.13),.064,wood)
        ball('Blade',(-.299*s,0,1.13),(.175,.072,.319),surf if s<0 else gold,10,(0,-.548*s,0))
    fit('squirrels-acorn-vault')
    ball('Acorn seed',(0,0,.579),(.487,.399,.57),wood,11)
    barrel('Cupule',(0,0,.897),.583,.335,bark,n=14,end=.447)
    line('Sprout',(0,0,1.045),(.165,0,1.417),.073,cedar)
    card((0,-.433,.683),.644,.21)
    frame('the_squirrels_key',at(9.136,223,2.93))
    sweep('Tail',[(.08,0,-.307),(.472,.069,-.223),(.384,.045,.236),(.157,.042,.348)],[.148,.234,.215,.092],stone[5],8)
    ball('Keeper',(-.052,-.083,-.228),(.216,.159,.331),stone[3],9)
    ball('Head',(-.069,-.187,.081),(.226,.195,.183),silver,9)
    for s in sides:
        blade((-.078+.158*s,-.14,.168),V((.08*s,0,.228)),.106,slate)
    eyes((-.057,-.358,.166),.104,.081,-.017)
    ball('Button nose',(-.105,-.372,.091),.043,coal,7)
    fit('nssa-sluice')
    for i in range(5):
        x=i*.474-.935
        block('Watercourse',(x,0,.156+i*.097),(.522,.963,.259),aqua,.067)
        block('Foam',(x,-.447,.288+i*.097),(.442,.061,.066),silk)
    for s in sides:
        block('Sluice pillar',(.584*s,.17,.662),(.146,.34,1.21),wood,.039)
    block('Paddle',(.159,.154,.951),(1.31,.193,.341),jade,.036)
    frame('nessa',at(8.185,251,2.54))
    sweep('Loch arch',[(-.472,0,-1.267),(-.724,0,-.223),(-.618,0,.288),(-.289,0,.518),(.139,0,.275),(.187,0,.03)],
        [.15,.111,.168,.175,.219,.218],silver,10)
    ball('Head',(.159,0,0),(.35,.284,.307),surf,11)
    eyes((.121,-.222,.14),.131,.119,-.02)
    smile((.096,-.301,.014),.13)
    for i in range(4):
        blade((-.73,0,-.382+i*.213),V((-.29,0,.244)),.134,turquoise)

def council():
    marks((-.395,-1.38),{
        'dora':(-2.417,-1.67,502,509,-1.101,3.478,2.076,3.363,4.46),
        'easel':(1.228,-1.468,698,509,1.968,2.207,1.536,1.8,2.07),
        'conch':(-5.772,-1.522,305,509,-5.01,1.83,1.307,2.454,1.79),
        'ram':(4.439,-1.435,895,509,4.598,4.351,2.071,2.727,3.124),
        'nessa':(7.223,-1.614,1092,509,7.906,2.677,1.494,2.621,2.746),
        'toll':(-8.592,-1.433,108,509,-7.94,4.562,1.936,2.702,3.942),
    },mounts)
    theatre()
    platforms('cork')
    throne()
    dragon()
    ram()
    stag()
    velvet()
    fittings()
