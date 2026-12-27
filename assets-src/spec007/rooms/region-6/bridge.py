# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Janus. Two crystal banks over the river of amber. See dominion.py."""
start((1.197,-1.267),{
    'bridge':(1.971,-1.28,675,502,.621,3.45,1.918,7.213,4.913),
    'jar':(-8.48,-.831,75,502,-8.28,1.44,1.18,1.91,1.99),
    'well':(-6.88,-1.081,225,502,-8.47,4.22,2.13,2.45,2.25),
    'wheel':(-4.67,-1.04,525,502,-4.6,1.816,1.357,3.07,2.41),
    'crest':(-5.65,-1.291,375,502,-5.631,5.14,2.872,3.39,2.761),
    'train':(6.53,-1.17,973,502,7.39,4.25,2.69,3.99,2.26),
    'arch':(3.46,-1.12,825,502,4.492,1.957,1.479,2.953,2.613),
    'caliper':(8.184,-1.166,1126,502,8.081,1.61,1.21,2.929,2.031)
})

frame('river_of_amber')
rust=col('Terracotta','8e3a41')
wool=col('Cinnamon fleece','bb6047')
fire=col('Hot glass','ffb63e',.09,.85)
stream=col('Amber current','ea6431',.29,.28)
block('Channel',(0,3.79,-.81),(14,8.82,.19),rust)
for i in range(12):
    p=V(((i-5.5)*.77,8.223,-.312))
    jewel('Chasm',p,.879,rand(1.87,4.49),choose([lapis,blue,depths,teal]))

for i,m in enumerate((stream,ember,fire,brass,stream,ember,lamp,fire,ember,stream,brass,ember,fire)):
    x=(i-6)*.379
    pts=[V((x*(1-j*.037)+.18*sin(j*.69)+.971*sin(j*.18),j*.383,-.677+.009*sin(j*.816)))+v*X
         for j in range(22) for v in [-.189,.189]]
    mesh('Amber',pts,[(k,k+1,k+3,k+2) for k in range(0,42,2)],m)
for i in range(165):
    p=V((rand(-1.669,1.669),rand(.49,7.809),-.651))
    a=rand(.06,.31)
    q=Y*rand(.022,.065)
    mesh('Spark',[p-a*X,p-q,p+a*X,p+q],[(0,1,2,3)],choose([brass,sand,fire,ember]))
for s in sides:
    p=V((s*2.871,3.42,.623))
    lightwell(p+V((-s*1.109,-.848,.16)),1.69,ember)
    for i in range(19):
        p=V((s*rand(2.653,9.85),rand(3.47,9.57),-.09))
        jewel('Shard bank',p,rand(.34,.77),rand(2.72,4.66),choose([indigo,amethyst,blue,lapis]),Z+s*X*.132)
    for i in range(8):
        jewel('Prismatic shore',(s*(2.04+.117*i),7.989-i*.532,.421),.32,rand(1.818,3.213),choose([teal,opal,iris]))
    q=V((s*3.089,6.73,.17))
    turn('Quay keep',q,[(-2,.16),(.3,.519),(.51,.369),(3.112,.36),(3.29,.426),(3.46,.316),(4.074,.119)],blue,8)
    for h in (.42,2.617,3.25):
        barrel('Cornice',q+h*Z,.429,.108,gold,n=8)
    for x in [-.178,0,.178]:
        block('Light',q+V((x,-.374,2.039)),(.098,.044,.534),lamp)
    jewel('Finial',q+4.412*Z,.114,.54,ember)

frame('each_bank')
for slug in ['prefix-specimen-jar','native-answer-well','binding-hourwheel','uninvited-return-lock',
             'dns64-glassworks','phoenix-crystal-crest','mammoth-parcel-arch','segment-procession',
             'two-way-size-ferry','tailors-caliper']:
    p=base('PROP-'+slug)
    w,d,h=mounts['spec007:PROP-'+slug][3:6]
    balcony(p,w*.548,d*.61,.421,teal if p.x<0 else indigo)
    jewel('Support',p-Z*1.219,w*.351,2.476,steel)
balcony(base('MODEL-natalie-the-newt'),1.581,.81,.323,lapis)
p=base('MODEL-border-guardian-phoenix')
# The registered Phoenix reaches forward with the outer talons at rest.
balcony(p,.806,.758,.194,lapis)
jewel('Phoenix corbel',p-Z*.73,.52,1.385,teal)
for s in sides:
    q=p+X*(s*.749)
    line('Perch brace',q,q+Z*.496+s*X*.501,.032,gold,6)
    bead(q,.057,lamp)
for s in sides:
    p=V((s*2.609,3.049,.91))
    barrel('Mooring',p,.249,1.873,steel,n=10)
    for j in range(3):
        barrel('Brace',p+Z*(.731+j*.112),.293,.047,gold,n=9)
    lantern(p+Z*1.285,1.493)
    wire('Harp',[p+Z*.899,p+X*.606*s+Z*.516,p+X*1.099*s+Z*.579,p+X*1.933*s+Z*1.99],.036,gold)

install('PROP-friendship-bridge')
for s in sides:
    p=V((1.891*s,0,.88))
    block('Abutment',p,(1.519,1.941,.371),lapis,.067)
    for j in range(5):
        block('Crystal tread',p+Z*.117+X*(j-2)*.291,(.267,1.879,.137),ice if s<0 else lilac,.024)
    for z in [-.118,.125]:
        block('Trim',p+Z*z-Y*.937,(1.529,.156,.062),gold,.018)
    for i in range(5):
        q=V((s*(1.242+i*.313),-.832,.622-.092*i))
        jewel('Drop crystal',q,.136,.623+.14*i,opal if s<0 else iris)
    disk(p-Y*1.006,.186,bronze)
    star(p-Y*1.115,.162,lamp)
for s,key in [(-1,'village'),(1,'press')]:
    event(key+'_span',(s*1.696,2.766,.994),'joined','across',-s*1.139)
    block('Tongue',origin,(1.14,.711,.387),teal if s<0 else indigo,.039)
    for j in range(3):
        x=(j-1)*.341
        jewel('Pin',(x,-.405,0),.116,.279,ice if s<0 else lilac,U)
    for z in [-.171,.171]:
        line('Ferrule',(-.568,-.374,z),(.568,-.374,z),.024,gold)
event('postcard',(0,1.814,1.061),'joined')
packet(origin,1.11)
event('binding',(0,1.915,1.862),'joined')
disk(origin,.196,teal)
star(F*.08,.169,tide,8)

# Janus stands over the missing middle. A row of paired light spots opens
# along the paws on a confirmed return, independent of the native cab.
install('MODEL-janus-the-jaguar')
fur=col('Midnight fur','582f70')
cheek=col('Heather','ae71ad')
sweep('Tail',[(.619,.411,.677),(1.218,.448,.889),(1.761,.319,1.586),(1.897,.128,2.112),(1.669,.091,2.399),(1.49,.096,2.164)],
      [.163,.127,.149,.168,.147,.101],fur,9)
for s in sides:
    sweep('Haunch',[(s*.436,.212,.746),(s*.98,.328,.67),(s*1.343,.254,.169)],[.512,.349,.194],fur,12)
    sweep('Foreleg',[(s*.59,0,.904),(s*.993,-.163,.586),(s*1.283,-.452,.184)],[.317,.236,.169],fur,10)
    ball('Paw',(s*1.41,-.49,.173),(.361,.351,.171),cheek,12)
    for j in range(3):
        ball('Toe',(s*1.41+(j-1)*.146,-.711,.143),(.089,.119,.107),sand,8)
    for i in range(3):
        p=V((s*(.908+.179*i),-.391-.091*i,.738-.18*i))
        ring(p,.091,ink,.028,9)
        bead(p,.052,pinkgem)
ball('Chest',(0,.059,.916),(.809,.62,.732),fur,17)
ball('Breast',(0,-.263,.779),(.472,.432,.539),milk,14)
for s in sides:
    for m,r,y in [(fur,.361,0),(ink,.277,-.063),(pinkgem,.185,-.127)]:
        ball('Ear',(s*.741,y,2.401),(r,.163,r),m,13)
ball('Brow',(0,-.041,1.81),(1.046,.76,.924),fur,22)
for s in sides:
    ball('Eye stripe',(s*.426,-.55,2.018),(.41,.19,.393),cheek,15)
    eye((s*.418,-.711,2.06),.241,ice if s<0 else gold)
    ball('Muzzle',(s*.217,-.673,1.597),(.381,.279,.299),milk,14)
    for j in range(3):
        x=s*(.697+.103*j)
        p=V((x,-.607+.118*j,1.674+.063*j))
        disk(p,.091,ink,.038,8)
        if s<0: bead(p+F*.029,.047,ice)
        else: star(p+F*.029,.056,lamp,5)
        wire('Whisker',[(s*.391,-.921,1.63-j*.084),(s*.839,-.937,1.626-j*.107),
                        (s*1.191,-.798,1.71-j*.159)],.016,sand)
    for j in range(3):
        bead((s*(.27+j*.089),-.915,1.642+.047*j),.027,plum)
for j in [-1,0,1]:
    p=V((j*.249,-.481,2.539-.071*abs(j)))
    disk(p,.109,ink,.059,9)
    bead(p+F*.043,.062,cheek)
ball('Nose',(0,-.926,1.836),(.187,.139,.121),ink,12)
bead((-.069,-1.043,1.914),.034,snow)
smile((0,-.933,1.584),.249)
for s,key in [(-1,'dots'),(1,'fans')]:
    event(key,(s*1.083,3.356,1.828),'joined')
    for j in range(3):
        p=V(((j-1)*s*.165,(1-j)*.097,(1-j)*.178))
        if s<0: bead(p,.079,tide)
        else: star(p,.107,lamp,5)

# Natalie and the Phoenix have pre-existing identities. Their independent
# assemblies replace these two silhouettes, leaving the crest and cuffs.
install('MODEL-natalie-the-newt')
sweep('Flat tail',[(.16,0,.46),(-.478,.078,.289),(-1.21,.136,.371),(-1.461,.024,.841),(-1.119,0,1.283)],
      [.327,.286,.189,.143,.062],rose,11)
for j in range(4):
    bead((-.41-.237*j,-.172,.389+.061*j),.081,sand)
ball('Torso',(.322,-.06,.651),(.636,.424,.408),red,14)
ball('Head',(.526,-.133,1.176),(.626,.399,.472),rose,16)
for s in sides:
    eye((.526+s*.289,-.442,1.37),.172,opal)
    q=V((.454+s*.661,-.381,.332))
    line('Arm',(.454+s*.243,0,.708),q,.081,rose)
    ball('Hand',q,.129,rose,9)
    ring(q+Z*.118,.113,pearl,.039,10)
smile(V((.526,-.559,1.138)),.236)
for s in sides:
    event('cuff_'+str(s),(-3.831+s*.539,2.669,1.002),'joined','across',-s*.403)
    ring(origin,.149,tide,.042,11)

install('MODEL-border-guardian-phoenix')
for s in sides:
    for i in range(6):
        a=V((s*.31,0,1.06+.127*i))
        b=V((s*(1.187+i*.109),.05,1.31+.254*i))
        sweep('Flight',[a,a.lerp(b,.66)-Z*.108,b],[.144,.126,.029],[indigo,iris,ice][i%3],7)
    jewel('Train',(s*.209,0,.548),.23,1.03,snow,Z+s*X*.25)
ball('Mantle',Z*1.278,(.48,.41,.709),indigo,13)
ball('Crown',Z*1.973,(.428,.4,.471),iris,14)
for s in sides:
    eye((s*.181,-.319,2.083),.121,ember)
jewel('Beak',(0,-.432,1.95),.119,.35,gold,-Y)
for j in range(3):
    wire('Hook',[(0,0,2.243),((j-1)*.223,0,2.532),((j-1)*.248,-.21,2.71),((j-1)*.271,-.31,2.631)],.046,ice)

install('PROP-phoenix-crystal-crest')
for s in sides:
    jewel('Facet',(s*.289,0,.436),.251,.744,ice if s<0 else lilac,U,4)
for i in range(-1,2):
    sweep('Hooked crest',[(0,0,.503),(i*.359,0,1.096),(i*.432,-.053,1.369),(i*.493,-.21,1.166)],
          [.038,.099,.071,.013],gold,7)

install('PROP-dns64-glassworks')
plate((0,0,1.043),1.643,.366,.369,opal)
for i in range(4):
    p=V(((i-1.5)*.389,0,.506))
    plate(p,.338,.664,.469,brass)
    plate(p+F*.261,.221,.523,.059,blue)
    jewel('Blank mold',p+F*.303,.071,.319,ice,U)

install('PROP-native-answer-well')
turn('Well',origin,[(0,1.017),(.581,.996),(.652,1.081),(.739,.871)],teal,17,ratio=.683)
oval('Water',Z*.656,.838,.583,.063,ice)
for s in sides:
    line('Post',(s*.724,0,.671),(s*.724,0,1.799),.061,gold)
line('Crank',(-.96,0,1.79),(.96,0,1.79),.11,bronze)
line('Rope',(0,0,.966),(0,0,1.891),.031,sand)
barrel('Bucket',Z*1.135,.231,.403,brass,n=10,end=.368)

install('PROP-prefix-specimen-jar')
turn('Ampoule',origin,[(0,.32),(.112,.412),(.341,.631),(1.013,.63),(1.289,.229),(1.671,.199)],opal,12)
barrel('Stopper',Z*1.626,.214,.27,gold,n=11)
for s in sides:
    wire('Gleam',[(s*.419,-.44,.326),(s*.442,-.447,.991),(s*.161,-.152,1.277)],.036,pearl)
plate((0,-.617,.732),.547,.461,.113,sand)
star((0,-.726,.733),.191,red,7)

install('PROP-binding-hourwheel')
p=Z*.887
ring(p,.829,gold,.057)
ring(p,.541,ice,.046)
for i in range(10):
    a=tau*i/10
    q=X*cos(a)+U*sin(a)
    line('Spoke',p+q*.187,p+q*.794,.024,brass,5)
    bead(p+q*.837,.082,opal)
    bead(p+q*.531,.049,pearl)
disk(p,.198,bronze)
star(p+F*.071,.169,lamp)
install('PROP-uninvited-return-lock')
arc('Shackle',(0,0,.721),.352,.068,gold,0,pi,X,U,n=15,h=.424)
plate((0,0,.469),.974,.752,.471,blue)
disk((0,-.263,.593),.144,ink)
plate((0,-.327,.447),.122,.327,.09,ink)

install('PROP-dual-stack-skylift')
for s in sides:
    wire('Cable',[(s*.346,0,.186),(s*.671,0,1.609),(s*.687,.43,3.698)],.044,gold)
for i in range(3):
    barrel('Transfer station',Z*(.09*i),.761-.121*i,.113,[brass,ink,teal][i],n=13)
# The clear cab is an observation, never the default sky ornament.
event('direct_cab',(3.55,6.03,2.043),'native')
turn('Cab',origin,[(0,.287),(.39,.582),(.562,.563)],opal,11)
arc('Handrail',Z*.563,.568,.039,gold,n=16)
for s in sides:
    line('Wire',(s*.448,0,.343),(s*.361,0,1.018),.026,snow)
packet((0,-.13,.789),.551)

install('PROP-segment-procession')
for i in range(5):
    p=V(((i-2)*.762,0,.786+.178*cos(1.58*i)))
    ball('Carriage',p,(.453,.361,.426),opal,11)
    ring(p+F*.337,.201,gold,.029,9)
    jewel('Window',p+F*.366,.101,.216,tide,U)
    bead(p-Z*.361,.136,brass)
p=V((1.156,-.192,1.519))
ball('Sid',p,(.509,.391,.481),pearl,14)
for s in sides:
    eye(at(p,.211*s,.063,.326),.132,teal)
    ring(at(p,.211*s,.063,.469),.173,bronze,.028,11)
smile(at(p,0,-.117,.419),.159)
barrel('Hat',p+Z*.469,.354,.277,blue,n=10,end=.461)
oval('Peak',p+Z*.351-Y*.189,.431,.293,.061,gold)

install('PROP-mammoth-parcel-arch')
p=Z*1.679
ball('Max',p,(.902,.581,.82),wool,17)
for s in sides:
    ball('Ear',p+s*.888*X,(.485,.244,.696),rust,13)
    eye(p+V((s*.421,-.509,.079)),.166,gold)
    sweep('Tusk',[(s*.464,-.241,1.339),(s*.786,-.426,.688),(s*1.171,-.531,.612),(s*1.391,-.523,1.028)],
          [.171,.128,.092,.021],milk,9)
    block('Parcel shelf',(s*.584,0,.142),(1.071,.977,.242),blue,.056)
for j in range(5):
    ball('Fringe',(j*.242-.484,-.381,2.17+.094*cos(j*1.58)),(.221,.201,.234),rust,9)
sweep('Trunk',[(0,-.541,1.681),(.026,-.67,1.008),(-.119,-.563,.621),(-.397,-.612,.729)],
      [.174,.159,.126,.127],wool,9)
install('PROP-tailors-caliper')
for s in sides:
    line('Needle',(s*.772,0,.292),(0,0,1.717),.093,sand,8,end=.049)
    line('Tip',(s*.772,0,.292),(s*.881,0,.114),.069,gold,7,end=.009)
disk(Z*1.642,.222,bronze)
star(Z*1.642+F*.07,.148,lamp,5)
line('Bolt',(-.628,0,.344),(.628,0,.344),.226,lilac,10)
install('PROP-two-way-size-ferry')
line('Balance',(-.502,0,.614),(.502,0,.614),.056,gold)
barrel('Pivot',Z*.313,.109,.602,teal,n=7)
for s in sides:
    ring((s*.264,0,.879),.203,ice if s<0 else pink,.029,12)
