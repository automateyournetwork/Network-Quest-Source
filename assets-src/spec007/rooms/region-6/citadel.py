# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Citadel. The old web on a globe, two separate repairs. See dominion.py."""
start((-3.38,-1.31),{
    'mirror':(-.43,-1.11,526,502,-.34,3.14,1.86,5.99,4.69),
    'cleats':(-8.09,-1.17,75,502,-7.95,1.61,1.15,2.89,1.99),
    'cube':(-5.16,-1.09,375,502,-4.67,1.61,1.09,2.55,2.01),
    'lattice':(4.15,-1.17,825,502,4.58,1.83,1.28,2.87,2.61),
    'reeds':(-6.56,-.91,225,502,-7.88,4.27,2.73,2.88,2.71),
    'shard':(6.61,-.98,973,502,7.99,4.12,2.69,2.52,2.35),
    'lens':(2.47,-1.19,676,502,4.59,5.37,2.83,2.96,2.69),
    'prism':(8.23,-1.18,1126,502,8.15,1.54,1.19,2.81,2.01)
})

# The cupola is a second astrolabe. Buildings show between its ribs.
frame('cupola',exposure=.84)
p=screen(0,.927,6.46)
for r,w,m in [(5.82,.138,steel),(5.69,.049,brass),(5.516,.018,gold),(5.41,.071,blue),
              (4.906,.091,lapis),(4.821,.026,opal)]:
    arc('Meridian',p,r,w,m,0,pi,X,U,n=46)
for i in range(37):
    a=i*pi/36
    q=X*cos(a)+U*sin(a)
    if i%3:
        line('Minute',p+q*5.407,p+q*5.061,.026,gold,5)
    else:
        line('Hour',p+q*5.407,p+q*4.91,.069,brass,8)
        disk(p+q*5.16+F*.06,.182,steel)
        star(p+q*5.16+F*.121,.129,lamp,6)
for s in sides:
    p=V((s*6.06,5.71,.46))
    turn('Pier',p,[(-3,.551),(.391,.592),(.49,.448),(3.71,.341),(3.968,.549),(4.137,.512),
                   (4.42,.35),(7.138,.04)],blue,9)
    for x in range(3):
        line('Flute',p+X*(x-1)*.227-Y*.391,p+X*(x-1)*.185-Y*.303+Z*3.86,.042,ice,6)
    for z in [0,.42,3.764,4.028,4.312]:
        barrel('Capital',p+Z*z,.561,.089,gold,n=9)
    for x in [6.91,8.92]:
        p=V((s*x,5.98,.74))
        jewel('Buttress',p,.542,6.326,amethyst)
        bead(p+Z*3.273,.092,tide)
    for i in range(11):
        # Spiralling stair rising to the observatory.
        a=pi*.5+i*.228
        p=V((s*(6.79+.95*sin(a)),6.04+.54*cos(a),i*.266))
        block('Pearl stair',p,(1.24,.702,.137),pearl,.026,(0,0,s*a))
        line('Gilt lip',p-X*.49-Y*.35,p+X*.49-Y*.35,.036,gold,5)
frame('suspended_laboratories')
for slug in ['static-exit-cleat','router-identity-cube','star-path-lattice','ripng-ice-reeds','ibis-memory-shard',
             'family-observatory','packet-too-big-prism','highland-springboard','backbone-bifurcation']:
    p=base('PROP-'+slug)
    w,d,h=mounts['spec007:PROP-'+slug][3:6]
    balcony(p,.539*w,.628*d,.451,blue)
    jewel('Hanging support',p-Z*1.75,w*.367,3.93,amethyst)
p=base('MODEL-professor-osprey')
balcony(p,1.191,.872,.415,teal)
jewel('Spindle',p-Z*1.125,.814,2.213,lapis)
for i in range(3):
    arc('Collar',p-Z*(.33+i*.127),.801,.033,gold,n=16)
p=base('PROP-citadel-relief-globe')
balcony(p,1.17,.952,.529,amethyst)
lightwell(p+V((0,-.52,1.16)),1.319,tide)

# The five sockets and seven equal-width wires are W09's intact topology.
# Nothing here distinguishes a winning path or predicts either recalculation.
sockets={'A':(-1.01,.071),'B':(-.205,.827),'C':(-.249,-.301),'D':(.89,.249),'E':(.499,-.797)}
edges=['AB','AC','CB','BD','CD','DE','CE']
scene['topology']=json.dumps(edges)
def web(p,k,m,deep=False):
    def position(node):
        x,y=sockets[node]
        return at(p,x*k,y*k,(sqrt(1.414**2-x*x-y*y) if deep else .06)*k)
    for edge in edges:
        line('Link '+edge,position(edge[0]),position(edge[1]),.046*k,m,7)
    for key in sockets:
        q=position(key)
        disk(q,.179*k,bronze,.14*k,12)
        disk(q+F*.081*k,.127*k,lamp,.061*k,9)
        star(q+F*.115*k,.097*k,lightning,5)
install('PROP-citadel-relief-globe')
p=Z*1.774
turn('Gimbal',origin,[(0,.67),(.117,.852),(.186,.583),(.376,.21)],gold,12)
for i in range(6):
    a=pi*i/6
    arc('Meridian',p,1.422,.018,ice if i%2 else aqua,u=X*cos(a)+Y*sin(a),v=Z,n=28)
for i in [-2,-1,0,1,2]:
    arc('Latitude',p+Z*.491*i,sqrt(1.422**2-(i*.491)**2),.018,aqua if i else ice,n=24)
ring(p,1.509,gold,.066,32)
ring(p,1.415,tide,.022,32)
for i in range(20):
    a=tau*i/20
    bead(at(p,1.502*cos(a),1.502*sin(a),.064),.047,lamp)
web(p,1,gold,True)
for s in sides:
    jewel('Polar pin',p+Z*1.452*s,.149,.431,pearl)
    bead(p+X*1.468*s,.143,brass)

# Osprey's white brow, hooked bill, dark wing stripe and fork of chalk.
install('MODEL-professor-osprey')
cocoa=col('Flight feather','49354c')
rust=col('Scapular','835160')
for s in sides:
    for i in range(6):
        a=V((s*(.251+.064*i),.14,.956+.101*i))
        b=V((s*(1.33+.107*i),.124,1.03+.263*i))
        v=b-a
        sweep('Primary',[a,(a+b)*.5+Z*.12,a.lerp(b,.839)+Z*.086,b],[.111,.154,.126,.034],
              cocoa if i%2 else rust,7)
        line('Quill',a-Y*.122,b-Y*.048,.018,gold,4)
    wire('Wing stripe',[(s*.344,-.03,1.346),(s*.881,-.044,1.781),(s*1.319,-.06,1.96)],.116,milk)
    for i in range(3):
        ball('White covert',(s*(.493+.179*i),-.042,1.156+.158*i),(.261,.099,.123),snow,9,(0,-.436*s,0))
    line('Shank',(s*.175,0,.582),(s*.244,0,.093),.071,brass)
    for j in range(3):
        wire('Talon',[(s*.246,0,.109),(s*(.243+(j-1)*.097),-.221,.061),
                      (s*(.252+(j-1)*.111),-.312,.031)],.043,gold)
for s in sides:
    line('Forked chalk',(.271,-.238,.111),(.79,-.271,.151+s*.109),.041,milk)
ball('Mantle',(0,.045,.912),(.477,.386,.759),cocoa,16)
ball('Breast',(0,-.178,.93),(.412,.349,.639),milk,15)
for i in range(6):
    jewel('Breast dapple',((i%3-1)*.166,-.514,.778+.203*(i//3)),.041,.123,rust,U,4)
ball('Crown',(0,-.111,1.699),(.61,.469,.589),milk,17)
for s in sides:
    ball('Mask',(s*.323,-.482,1.793),(.349,.141,.229),cocoa,12,(0,-.345*s,0))
    eye((s*.249,-.572,1.824),.168,ember)
    line('Brow',(s*.073,-.641,1.99),(s*.509,-.541,2.131),.049,snow,8)
sweep('Hooked bill',[(0,-.541,1.727),(0,-.771,1.698),(0,-.831,1.551),(0,-.774,1.416)],
      [.123,.164,.092,.011],gold,10)
for i in range(3):
    jewel('Crest',((i-1)*.213,.083,2.209),.111,.403,snow,Z+(i-1)*.376*X)

install('PROP-neighbour-skywalk')
for s in sides:
    p=X*s*1.396+Z*.491
    block('Landing',p,(1.313,1.114,.279),lapis,.048)
    for j in range(4):
        block('Glass tread',p+X*(j-1.5)*.291+Z*.153,(.267,1.068,.119),ice,.026)
    for t in sides:
        line('Side rail',p+t*Y*.568-X*.651,p+t*Y*.568+X*.651,.054,gold,7)
    jewel('Beacon',s*1.859*X+Z*.944,.136,.721,tide)
for s,key in [(-1,'west'),(1,'east')]:
    event(key+'_joint',base('PROP-neighbour-skywalk')+V((s*1.139,-.247,.534)),'full','across',-s*.769)
    block('Toothed arm',origin,(.739,.959,.228),opal,.038)
    for j in range(3):
        plate(at(origin,(j-1)*.218,0,.484),.148,.157,.056,lamp,.014)
event('synchronised',(-.84,1.051,.942),'full')
star(origin,.216,tide,8)
event('stranded',(-2.05,1.55,1.821),'arrived','retire')
packet(origin,.769)
event('first_piece',(.084,1.58,1.551),'arrived')
packet(origin,.497)
event('last_piece',(.739,1.58,1.551),'arrived')
packet(origin,.441)
event('receiver',(.416,1.29,1.839),'arrived','raise',.266)
star(origin,.171,lamp,6)

install('PROP-static-exit-cleat')
for s in sides:
    x=s*.698
    barrel('Cleat',(x,0,.686),.164,1.36,teal,n=8)
    line('Crossbar',(x-.489,0,1.22),(x+.489,0,1.22),.121,gold,8)
    for i in range(3):
        arc('Rope',(x,0,.56+.084*i),.245,.048,ice if s<0 else pink,n=11)
    wire('Interface strand',[(x,-.164,.5),(x*.681,-.239,.331),(x*.218,-.286,.259)],.056,ice if s<0 else pink)

install('PROP-router-identity-cube')
plate((0,0,.821),2.329,1.536,.732,brass,.068)
plate((0,-.264,.894),2.233,1.401,.511,blue,.061)
for i in range(32):
    p=at((0,-.264,.894),(i%8-3.5)*.256,(1.5-i//8)*.291,.306)
    jewel('Switch '+str(i),p,.107,.228,ice if i%2 else pearl,U,4)

install('PROP-backbone-bifurcation')
oval('Foot',Z*.163,.661,.509,.326,lapis,9)
for s in sides:
    arc('Alternative',(s*.169,0,.853),.511,.057,lilac if s>0 else ice,u=X*.891+Y*.382*s,v=Z,n=15)
plate((0,-.318,.59),.431,.479,.091,gold)
plate((0,-.386,.59),.273,.299,.045,teal)

install('PROP-star-path-lattice')
p=Z*.918
ring(p,.913,amethyst,.061,23)
web(p,.956,ice)
install('PROP-highland-springboard')
for s in sides:
    block('Shelf',(.674*s,0,.71+.391*s),(.922,.687,.164),teal,.046)
    wire('Spring',[(s*.718,0,.653+.391*s),(s*.372,0,.293),(0,0,.134)],.043,gold)
bead((0,0,.154),.129,ember)

install('PROP-ripng-ice-reeds')
for i in range(8):
    x=(i-3.5)*.299
    h=1.757+.896*cos(i*.849)
    barrel('Pipe',(x,0,h*.5),.129,h,opal if i%2 else iris,n=9)
    barrel('Lip',(x,0,h),.149,.111,gold,n=9)
    barrel('Mouth',(x,0,h+.063),.114,.021,ink,n=9)
    line('Glint',(x-.049,-.119,.077),(x-.049,-.119,h-.072),.016,ice,4)
plate((0,-.179,.441),2.449,.239,.099,bronze)
for i in range(8):
    bead(((i-3.5)*.299,-.229,.441),.054,pearl)

install('PROP-ibis-memory-shard')
arc('Sandstone arch',Z*.726,.968,.136,brass,0,pi,X,U,n=16,h=1.28)
for s in sides:
    barrel('Pillar',(s*.968,0,.38),.141,.76,gold,n=8)
jewel('Memory',Z*1.031,.586,1.891,lilac,U,5)
for i in range(4):
    plate(at(Z*1.038,0,(i-1.5)*.173,.486),.74-abs(i-1.5)*.16,.069,.056,lily,.013)

install('PROP-family-observatory')
p=Z*1.301
ring(p,1.151,gold,.041)
arc('Orbit',p,1.113,.048,ice,u=(X+Y*.86).normalized(),v=Z,n=25)
d=V((.873,-.647,.549)).normalized()
for a,b,r,m in [(-1.13,.431,.287,teal),(-.873,-.626,.348,brass),(.267,.86,.427,blue),(.71,.989,.521,gold)]:
    line('Scope',p+d*a,p+d*b,r,m,12,end=r*1.13)
barrel('Objective',p+d*1.019,.503,.058,ice,d,14)
star(p+d*1.061+F*.049,.258,lightning)

install('PROP-hop-limit-cascade')
for i in range(4):
    p=V(((i%2-.5)*.306,0,.24+i*.464))
    turn('Measuring cup',p,[(-.14,.081),(.154,.236),(.181,.238)],brass,8)
    bead(p+Z*.198,.093,ice)
install('PROP-packet-too-big-prism')
for s in sides:
    p=V((s*.62,0,.914))
    jewel('Prism',p,.426,1.629,iris if s<0 else opal,Z+s*X*.294,4)
    for j in range(5):
        line('Calibration',(s*.59,-.416,.52+j*.163),(s*.781,-.416,.52+j*.163),.021,milk,4)
plate((0,-.043,.865),.127,1.567,.278,gold)
plate((0,-.257,.989),.619,.109,.312,snow)
