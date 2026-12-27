# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Crooked Creek. A parchment mill pond at blue hour."""
from atelier import *


def lily(p,r,m,flower=False):
    p=V(p)
    v=[p]+[p+r*(X*cos(.73+k*.331)+Y*sin(.73+k*.331))+Z*(.045+.057*sin(k*1.71))
           for k in range(18)]
    mesh('Lily pad',v,[(0,j,j+1) for j in range(1,18)],m)
    for k in range(1,19,4):
        line('Vein',p+.023*Z,p.lerp(v[k],.937)+.017*Z,.017*r,lime,4,.004)
    if flower:
        for i in range(7):
            q=p+r*(X*cos(tau*i/7)+Y*sin(tau*i/7))
            line('Water lily',p,p.lerp(q,.338)+Z*.351*r,r*.144,pearl if i%2 else peach,5,r*.031)
        ball('Anther',p+Z*.225*r,.175*r,gold,6)


def reeds(p,k):
    p=V(p)
    for i in range(7):
        q=p+X*rand(-.35,.32)+Y*rand(-.11,.17)
        a=q+k*(X*rand(-.28,.281)+Y*rand(-.17,.18)+Z*rand(.61,1.31))
        if i%3:
            line('Acorus',q,a,.088*k,pick([pine,sage,jade]),4,.004)
        else:
            line('Rush',q,a,.018*k,sage,5)
            line('Reed mace',a-Z*.19*k,a+Z*.134*k,.059*k,copper,6,.045*k)
            ball('Jewel of dew',a+Z*.141*k,k*.036,fire,6)


def willow(p,k,lean):
    """Curving split bole, ribs, and hanging paper strips in three colours."""
    p=V(p)
    limbs=[p+Z*k*v+X*k*x*lean for v,x in [(0,0),(.91,.16),(1.98,-.166),(2.85,.125),(3.65,.55),(4.73,.315),(5,1.021)]]
    sweep('Willow',limbs,[k*r for r in (.556,.386,.305,.282,.212,.159,.051)],walnut,9)
    for q in [-.18,.13]:
        sweep('Sapwood',[x+k*X*q-Z*.07-Y*(.429-i*.066)*k for i,x in enumerate(limbs[:5])],
              .032*k,wood,5)
    for i in range(5):
        a=limbs[3 if i%2 else 4]
        dx=k*(i-1.58)*1.026*lean
        b=a+X*dx*.58+Z*k*.929
        c=a+X*dx+Z*k*rand(.66,1.37)+Y*rand(-.46,.453)
        sweep('Forked branch',[a,b,c],[.196*k,.122*k,.063*k],walnut,7)
        for j in range(3):
            q=c+X*k*(j-1)*.471+Z*rand(-.25,.113)
            ball('Canopy',q,(k*.96,k*.773,k*.562),pick([pine,teal,blue]),8)
        for j in range(9):
            q=c+X*k*(j-4)*.236-Y*.694*k
            l=k*rand(.803,2.071)
            if abs(q.x)<8.56: l=min(l,.612)
            a=q+X*.135-Z*l*.54
            b=q-X*.067-Z*l
            m=pick([teal,jade,pine,sage])
            mesh('Hanging leaf',[q-X*.087,q+X*.086,a+X*.05,b,a-X*.065],[(0,4,2,1),(4,3,2)],m)
            if not j%3:
                line('Silk thread',q+F*.051,b+F*.051,.012,gold,4)
                ball('Firefly',b,.047*k,fire,6)


def village():
    sky((244,144,107),(53,67,127),bone)
    frame('opposite_bank')
    sun((3.211,16.3,-1.153),.861)
    amethyst=col('Violet crest','715070')
    lavender=col('Blush','b47182')
    for i in range(17):
        ridge(((i-8)*2.209,15.288,-2.154),rand(2.623,4.115),rand(1.311,2.321),
              [slate,amethyst,lavender],peach)
    for i in range(46):
        x=(i-22)*.684
        h=rand(1.03,2.48)
        barrel('Paper poplar',(x,12.76,h*.5-.465),rand(.321,.79),h,pick([pine,teal,navy]),n=6,end=.03)
    for i in range(22):
        x=(i-11)*1.31
        y=11.181+rand(-.37,.39)
        p=V((x,y,-.738))
        ball('Old bank',p,(1.51,1.43,1.286),pick([pine,teal]),8)
        if -2<x<1 or 2<x<4.4: continue
        k=rand(.59,.949)
        if i%5==0:
            spire(p+Z*1.128,k,stone,damask)
            continue
        block('Reed house',p+Z*1.486,(k,k*.83,1.08),pick([wood,stone,bone]))
        for s in sides:
            block('Thatched roof',p+Z*2.189+X*.27*k*s,(.864*k,1.089*k,.172),pick([cherry,rosewood,wood]),.016,(0,s*.684,0))
            block('Lattice',p+Z*1.726-Y*.427*k+X*k*s*.229,(.212*k,.042,.317),fire)
            block('Mullion',p+Z*1.726-Y*.459*k+X*k*s*.229,(.027,.042,.317),walnut)
    frame('water_meadows',exposure=.93)
    lagoon=col('Ink water','145462',.12)
    ripple=col('Current','247c83',.17)
    block('Still pool',(0,6.311,-.139),(47,13.1,.236),lagoon)
    # Follow the bend of the creek with ripples, reflections and split banks.
    for s in sides:
        for i in range(19):
            y=i*.633+.147
            x=s*(6.586-.027*y*y)+1.841*sin(y*.672)
            q=V((x+1.643*s,y,-.177))
            if s<0 and y<5.22: q.x-=1.69
            if s>0 and y<5.22: q.x+=1.51
            ball('Bend',q,(1.784,1.317,.623),pick([teal,sage,pine]),8)
            for j in range(2):
                a=q-X*s*(1.648+rand(-.25,.153))+Y*rand(-.334,.344)
                ball('Worn stone',a,(.42,.39,rand(.332,.521)),pick([slate,blue,teal]),7)
            if i%3==0:
                reeds(q-X*s*.741+.341*Z,rand(.68,1.032))
    for i in range(21):
        a=tau*i/21
        q=V((-.019+4.125*cos(a),5.591+sin(a)*1.869,.032))
        if abs(q.x)<1.72 and q.y>5.6: continue
        line('Broken curl',q,q+X*.271-Y*.067,.022,jade,4,.011)
    for i in range(13):
        p=V((1.841*sin(i*.477),i*.811+.21,.003))
        arc('Crescent',p,rand(.791,3.697),.018,ripple,.49,2.987,n=15,h=.461)
    for i in range(223):
        q=(rand(-9.19,9.283),rand(.311,11.38),.011)
        c=pick([ripple,jade,blue]) if abs(q[0]-3.78)>1 else pick([glint,peach,jade])
        block('Drift',q,(rand(.071,.708),.041,.012),c)
    for i in range(19):
        t=i*.484+.111
        q=V((cos(t)*3.817+1.123,sin(t)*1.971+6.598,.035))
        lily(q,rand(.286,.569),pick([sage,teal,jade]),i%3==0)
    for s in sides:
        for j in range(5):
            q=V((s*(10.361+j*1.717),3.917,-.417))
            ball('Marsh islet',q,(1.66,3.378,.812),pick([pine,teal]),9)
            reeds(q+Y*.371,.917)
        willow((s*9.893,4.337,.095),1.152,-s)
        willow((s*13.771,5.233,.033),1.002,-s)
    for s in sides:
        for i in range(5):
            q=V((s*(8.96+i*.805),.213,.049))
            reeds(q,rand(.773,1.523))
            lily(q+X*.362+Y*.327,.731,jade,True)


def frog():
    fitted('ripley',True)
    green=col('Ripley','67b634')
    p=V((0,.128,.953))
    ball('Hunched back',p,(1.024,.871,.835),green,18)
    ball('Buff waistcoat',pnt(p,0,-.058,.456),(.784,.596,.731),lime,15,tilt)
    for s in sides:
        ball('Bent knee',(s*1.062,.113,.656),(.474,.594,.749),green,13,(0,s*.464,0))
        ball('Flat sole',(s*1.072,-.368,.154),(.492,.618,.166),jade,12)
        for j in range(3):
            a=V((s*(1.037+(j-1)*.216),-.804,.127))
            b=a+X*.221*s-Y*.225
            line('Webbed toe',a,b,.086,green)
            ball('Toe pad',b,(.113,.128,.077),lime,8)
        q=V((s*.743,-.336,1.038))
        sweep('Forearm',[q,q+.21*s*X-.45*Z,q-.412*Z-.433*Y-.18*s*X],.167,teal)
        for j in range(3):
            ball('Finger',(s*(.521+j*.106),-.891,.619+.12*j),(.131,.126,.08),green,8)
    crest((0,-.798,.761),.224,cherry)
    p=V((-.067,-.026,1.739))
    ball('Wide grin',p,(1.21,.83,.642),green,20,tilt)
    ball('Chin',pnt(p,0,-.254,.381),(1.049,.496,.422),lime,16,tilt)
    for s in sides:
        ball('Eye ridge',pnt(p,s*.628,.404,.051),(.477,.443,.492),green,13,tilt)
        ball('Cheek',pnt(p,s*.884,-.081,.532),(.192,.12,.095),peach,10,tilt)
        for k in range(3):
            ball('Spot',pnt(p,s*(.916+.058*k),.103+.062*k,.467-k*.097),.038,teal,6)
    eyes(pnt(p,0,.426,.307),.622,.378,wood)
    smile(pnt(p,0,-.079,.873),.818,.206)
    for s in sides:
        ball('Nostril',pnt(p,s*.169,.109,.818),(.046,.046,.064),pine,7,tilt)
    # Reed cap, folded over one eye.
    for i in range(7):
        a=V((-.44,.249,2.473))
        line('Cap vane',a,(-1.42+.254*i,.254,2.583+.297*sin(i*.476)),.128,
             [teal,brass,jade][i%3],5,.045)
    arc('Cap band',(-.437,.163,2.53),.578,.053,glint,pi,tau,n=12,h=.265)


def count():
    frame('hanging_garden')
    p=V((7.36,3.94,4.482))
    sweep('Hanger',[(9.173,4.133,3.33),(8.73,4.042,4.428),(7.48,3.937,4.79),p],
          [.183,.124,.087,.043],walnut)
    for s in sides:
        line('Chandelier chain',(7.516+s*.75,2.338,4.996),(7.54+s*.812,1.92,1.394),.021,brass,5)
    fitted('count-downula',True)
    plum=col('Damson','4a2150')
    for s in sides:
        line('Hooked foot',(s*.205,0,1.666),(s*.172,0,2.394),.086,copper,6)
        ball('Folded wing',(s*.378,0,1.348),(.512,.453,.887),damask,15,(0,-s*.368,0))
        sweep('Wing spar',[(s*.72,-.11,.81),(s*1.04,-.13,1.654),(s*.626,-.211,2.039),(s*.33,-.367,1.794)],
              [.062,.121,.064,.043],cherry,7)
        line('Hook ear',(s*.384,0,.512),(s*.618,0,.037),.205,cherry,7,.038)
    p=V((0,-.184,.787))
    ball('Velvet face',p,(.627,.475,.599),plum,16)
    eyes(pnt(p,0,-.033,.393),.294,.241,copper)
    ball('Nose',pnt(p,0,.181,.479),(.151,.1,.113),peach,9)
    for s in sides:
        line('Small fang',pnt(p,s*.161,.251,.441),pnt(p,s*.133,.448,.444),.073,pearl,6,.012)
    crest((0,-.429,1.634),.182,damask)
    fitted('vegetable-chandelier')
    for j in range(2):
        r=.997-.341*j
        p=V((0,0,.367+j*.533))
        arc('Candle ring',p,r,.079,bronze,n=20,h=.555)
        for i in range(7):
            t=i*tau/7
            q=p+X*r*cos(t)+Y*.549*sin(t)
            ball('Turnip',q,(.168,.147,.184),pearl if i%2 else cherry,8)
            line('Radicle',q,q-Z*.278,.094,vellum,5,.018)
            barrel('Candle',q+Z*.29,.066,.369,vellum,n=7)
            ball('Flame',q+Z*.547,(.078,.078,.142),fire,7)


def sixteen():
    # The platform, including a future licensed replacement, submerges as a unit.
    motion=dict(cue='sunk',value='true',effect='raise',by=-1.43)
    key='spec007:PROP-sixteenth-lily-pad'
    anchor=next(obj for obj in scene.objects if obj.get('mountId')==key)
    for k,v in motion.items():
        anchor[k]=v
    fitted('sixteenth-lily-pad',**motion)
    barrel('Spring seat',(0,0,.124),.416,.248,brass,n=13)
    for j in range(3):
        arc('Spring',(0,0,.168+j*.083),.411,.031,glint,n=15)
    lily((0,0,.367),.941,sage)
    frame('sixteen',(-3.4,1.867,.817),cue='sunk',value='true',effect='raise',by=-.486)
    card((0,0,0),1.139,.704,teal)
    q=F*.172
    line('One',pnt(q,-.312,.228),pnt(q,-.312,-.218),.052,pearl)
    line('Serif',pnt(q,-.383,.149),pnt(q,-.312,.228),.046,pearl)
    arc('Six',pnt(q,.186,-.10),.142,.048,pearl,u=X,v=U,n=14,h=.117)
    arc('Stem',pnt(q,.215,-.069),.169,.048,pearl,1.202,pi,X,U,12,.287)
    frame('flood',(-3.4,2.22,.096),cue='sunk',value='true',effect='reveal')
    for j in range(3):
        arc('Rings on water',(0,0,.017*j),.71+j*.18,.023,aqua,.19,5.884,n=22,h=.366+.179*j)
    for k in range(8):
        angle=rand(.018,pi)
        ball('Spray',(cos(angle),sin(angle)*.52,rand(.14,.414)),rand(.028,.081),aqua,7)


def raft(p,w,m):
    p=V(p)
    for s in sides:
        mesh('Folded skiff',[p+X*w*x+Z*w*z+Y*y*.4 for x,z,y in [(-.5,.185,0),(-.29,0,s),(.32,0,s),(.5,.185,0),(0,.137,s)]],
             [(0,1,2,3,4)],m if s<0 else bone)
        line('Gunwale',p-X*w*.49+Z*w*.18,p+Y*s*.415+Z*.145*w,.036,glint,6)
        line('Gunwale',p+X*w*.49+Z*w*.18,p+Y*s*.415+Z*.145*w,.036,glint,6)
    barrel('Mast',p+Z*w*.287,.032,w*.553,wood,n=7)
    for s in sides:
        mesh('Sail',[p+Z*.513*w,p+Z*w*.192,p+Z*w*.182+s*X*w*.257],[(0,1,2)],vellum if s<0 else m)


def mills():
    fitted('lost-village-watermill')
    block('Grain mill',(.251,.233,.904),(1.831,1.131,1.832),stone,.047)
    for s in sides:
        block('Barley roof',(.251+s*.512,.204,2.074),(1.343,1.426,.194),cherry,.023,(0,s*.591,0))
        block('Loft light',(.245+s*.291,-.351,1.455),(.338,.072,.43),fire)
    for i in range(3):
        block('Timber framing',(.235+(i-1)*.571,-.396,1.411),(.079,.083,.797),walnut)
    for j in range(4):
        block('Siding',(.622,-.364,.241+j*.179),(.856,.052,.128),pick(cedar))
    for s in sides:
        line('Barley rafter',(.251,-.529,2.465),(.251+s*1.037,-.529,1.754),.062,brass,6)
    toothwheel((-.491,-.494,.804),.738,wood)
    frame('mill_chase')
    for j in range(16):
        x=-4.16+j*.166
        p=V((x,6.09,.06))
        line('Mill fall',p+Z*.689+Y*.207,p,.097,pick([teal,jade,blue]),6)
        ball('Foam',p-Y*.137,(.146,.198,.093),pick([jade,aqua]),7)
    for i in range(8):
        q=V((-1.591+i*.442,7.973,.617+.23*sin(i*.447)))
        block('Old road',q,(.441,.812,.116),pick(cedar),.028)
        barrel('Peg',q-Y*.336+Z*.18,.043,.376,walnut,n=7)
        if i:
            line('Rope',prior,q-Y*.336+Z*.313,.024,brass,5)
        prior=q-Y*.336+Z*.313
    for x in [-1.318,1.422]: barrel('Stilt',(x,7.968,.331),.108,.662,wood)
    for i in range(3): lily((2.72+i*.941,3.482+i*.07,.021),.399,jade,i==0)
    fitted('round-paddle')
    for s in sides:
        line('Paddle brace',(.018,.31,1.432),(s*.81,.161,.036),.112,wood,6)
    p=V((0,-.068,1.264))
    barrel('Axle',p,.224,.94,bronze,Y,10)
    arc('Rim',p,.929,.093,wood,u=X,v=U,n=30)
    for k in range(12):
        t=k*tau/12
        a=X*cos(t)+U*sin(t)
        line('Paddle arm',p,p+a*1.031,.069,brass,6)
        line('Paddle',p+a*1.08-.342*F,p+a*1.08+.318*F,.144,rosewood if k%2 else copper,6)
        ball('Brass leading edge',p+a*1.08+.32*F,.076,glint,6)
    crest(p+.34*F,.486,navy)
    frame('turn_of_news',(-.83,1.734,1.498),cue='sunk',value='true',effect='turn',by=-1.745)
    line('Round hand',(0,0,0),(.021,0,.741),.048,glint)
    barrel('Round bead',(.021,0,.73),.136,.128,fire,F,10)
    barrel('Axle button',(0,0,0),.097,.141,wax,F,10)
    fitted('stale-message-skiff')
    raft((0,0,0),1.932,cherry)
    frame('second_skiff',(3.488,6.78,.06))
    raft((0,0,0),1.754,blue)
    fitted('speedboat-decoy')
    for i,m in enumerate([navy,pearl,copper]):
        q=V((0,0,.206+.131*i))
        mesh('Racing hull',[q+x*X+s*y*Y+z*Z for s in sides for x,y,z in [(-1.586,.482,.281),(-1.36,.383,-.176),(1.011,.312,-.108),(1.633,.091,.422)]],
             [(0,1,2,3),(7,6,5,4),(0,3,7,4),(2,6,7,3),(0,4,5,1)],m)
    ball('Windscreen',(.188,.084,.805),(.633,.41,.404),aqua,11)
    for s in sides:
        block('Fins',(-1.031,s*.281,.772),(.157,.103,1.084),wax,.031,(0,-.438,0))
    crest((-.278,-.509,.452),.211,cherry)
    frame('short_raft',(5.023,3.488,.061))
    for i in range(6):
        barrel('Reed seat',((i-2.5)*.252,0,.078),.119,1.091,stone,Y,8)
    for s in sides:
        line('Tie',(-.744,s*.352,.174),(.744,s*.352,.174),.037,wood)
    fitted('garbage-basket-buoy')
    for i in range(7):
        barrel('Wicker', (0,0,.192+i*.119),.528+.039*i,.122,bronze if i%2 else wood,n=15)
    for k in range(13):
        t=k*tau/13
        v=X*cos(t)+Y*sin(t)
        line('Willow stake',.556*v+.067*Z,.786*v+.916*Z,.024,bone,5)
    barrel('Buoy spindle',(0,0,1.386),.11,1.427,navy,n=8)
    barrel('Buoy lamp',(0,0,1.708),.348,.609,peach,n=10)
    for j in [1.409,1.734,2.01]:
        barrel('Stripe',(0,0,j),.367,.093,pearl,n=10)
    barrel('Buoy cap',(0,0,2.126),.425,.144,navy,n=10,end=.082)


def workshop():
    fitted('creek-whisper-pipes')
    for i in range(3):
        x=(i-1)*.465
        h=1.586+.273*i
        barrel('Reed pipe',(x,0,h*.5),.154,h,brass,n=8)
        q=V((x,0,h))
        for j in range(4):
            barrel('Key',(x,-.158,h/2-.23*j+.286),.061,.052,navy,F,7)
        barrel('Voice',q,.151,.437,copper,F,10,.251)
        barrel('Throat',q+F*.225,.191,.046,ink,F,10)
    fitted('horizon-shutter')
    for i in range(6):
        block('Louver',(0,0,.135+i*.167),(1.541,.341,.13),pick(cedar),.013,(.346,0,0))
    for s in sides:
        block('Frame',(.711*s,-.178,.54),(.114,.141,1.057),brass)
    fitted('poison-inkpot')
    for s in [-1,0,1]:
        ball('Ink reservoir',(s*.322,0,.32),(.24,.335,.29),damask,10)
    barrel('Throat',(0,0,.513),.219,.243,gold,n=9)
    line('Nib',(0,0,.58),(.372,0,1.138),.048,pearl,5,.113)
    fitted('broadcast-duck-call')
    ball('Call',(0,0,.519),(.679,.437,.397),gold,12)
    ball('Green head',(.339,0,1.08),(.37,.34,.361),jade,11)
    eyes((.395,-.277,1.208),.142,.098)
    line('Bill',(.391,-.233,1.043),(.761,-.297,1.029),.096,copper,6,.149)
    line('Reed',(-.317,0,.613),(-.812,0,.992),.16,wood)
    fitted('maskless-mail-stencil')
    card((0,.12,.548),1.807,.884,slate)
    frame('mail_packet',(-5.95,.665,.727))
    packet((0,0,0),1.126)


def creek():
    marks((.613,-1.254),{
        'frog':(-8.181,-1.362,184,510,-5.187,2.93,1.061,5.41,4.614),
        'paddle':(-1.944,-1.374,407,510,-.83,2.43,1.368,2.424,2.51),
        'buoy':(1.183,-1.277,621,510,1.86,2.23,1.075,1.585,2.25),
        'boat':(3.283,-1.331,833,510,4.61,1.77,.761,3.225,1.394),
        'count':(8.486,-1.448,1057,510,7.36,3.94,3.059,2.36,2.471)
    },mounts)
    village()
    frame('fishing_platforms')
    for k in ['ripley','creek-whisper-pipes','horizon-shutter','poison-inkpot','maskless-mail-stencil',
              'lost-village-watermill','broadcast-duck-call']:
        pad(k,k=='ripley',pine)
    for x in [-8.78,-4.629,.551,6.423,9.021]:
        barrel('Dock post',(x,.346,.336),.131,.714,walnut,n=8)
        for j in [.383,.457,.53]:
            barrel('Hemp',(x,.346,j),.154,.064,bone,n=9)
        lantern((x,.346,.985),.704)
    frog()
    count()
    sixteen()
    mills()
    workshop()
    promenade('dock')
