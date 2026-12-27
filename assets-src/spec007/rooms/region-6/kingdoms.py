# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Five kingdoms. A tiny lily ferry on a deep lagoon. See dominion.py."""
start((-3.63,-1.27),{
    'ferry':(.68,-1.21,698,500,-.16,2.52,1.48,5.19,3.84),
    'buoy':(-4.89,-1.21,491,500,-4.53,2.4,1.21,2.96,2.77),
    'coral':(-8.32,-.91,97,500,-8.04,1.72,1.21,2.93,2.01),
    'chime':(-6.62,-1.19,294,500,-7.96,4.45,2.99,2.85,2.49),
    'mirrors':(4.59,-.97,903,500,4.58,2.89,1.53,4.03,3.88),
    'shell':(8.06,-1.28,1103,500,8.08,2.91,1.85,2.81,4.29)
})

frame('lagoon')
block('Deep water',(0,4.86,-.53),(53,10.1,.21),ocean)
for i in range(238):
    x,y=rand(-14,14),rand(.33,9.87)
    w,h=rand(.05,.63),rand(.009,.044)
    mesh('Fleck',[(x-w,y,-.41),(x,y-h,-.41),(x+w,y,-.41),(x,y+h,-.41)],[(0,1,2,3)],
         choose([aqua,blue,ice,opal,teal]))
for i in range(12):
    y=9.94-i*.143
    block('Far bank',(0,y,-.414),(53,.144,.016),choose([blue,teal,lapis]))
for s in sides:
    for i in range(16):
        p=V((s*rand(5.99,14),rand(1.63,8.4),-.52))
        jewel('Shoal tooth',p,.47,rand(1.4,3.6),choose(frost),Z+s*X*rand(.1,.49))

# Five silhouettes on ribbons of falling water. The middle tower remains
# distant and small to leave an open sea of stars above the cove.
for i,(x,h,k) in enumerate([(-8.74,4.74,1.39),(-4.18,4.29,1.36),(-.17,4.69,.74),(3.73,4.45,1.59),(8.79,4.31,1.27)]):
    p=screen(x,h,8.32)
    frame('high_island_'+str(i),p)
    for j in range(5):
        a=V((rand(-.78,.78),.24,0))
        jewel('Root',a-Z*.44,rand(.22,.42),rand(1.04,2.88),choose(lagoon))
    balcony(origin,1.25*k,.741*k,colour=blue)
    for j in range(6):
        a=V((j*.107-.294,.17,0))
        line('Vertical sea',a,a-Z*5.1,.041,choose([ice,opal,aqua]),4,end=.009)
    for s in sides:
        house(X*.797*s*k,k*.518,opal if i%2 else iris)
    house(origin,k,iris if i%2 else ocean)
    for s in sides:
        q=V((s*1.09*k,0,0))
        if i%2:
            wire('Anchor cable',[q,q+V((s*.44,0,-.24)),q+V((s*.84,0,.06)),q+V((s*.96,0,.99))],.025,teal)
            lantern(q+V((s*.94,0,1.03)),.62)
        for j in range(3):
            v=V((s*(.43+j*.19)*k,-.35,-.291))
            jewel('Hanging glass',v,.125,.61+.216*j,opal)

frame('moon_pads')
green=col('Lily enamel','37916c',.21,.23)
mint=col('Leaf edge','9ae290',.09,.45)
for x,y,z,w in [(-8.04,1.72,.22,1.55),(-4.55,1.46,.25,1.39),(-.84,3.71,.46,1.78),(1.84,3.64,.51,1.03),
                (4.35,1.71,.15,1.91),(8.08,1.52,.27,1.47),(3.91,3.89,.53,1.05)]:
    balcony((x,y,z),w,w*.625,.448,green)
    for i in range(5):
        a=(i-2)*.41
        p=V((x+w*sin(a),y-w*.621*cos(a),z-.17))
        jewel('Bud',p,.054,.23,mint,Z+X*sin(a))
for i in range(6):
    p=V((rand(-3.5,3.5),rand(5.16,6.21),-.19))
    oval('River lily',p,.441,.29,.056,green,11)
    for j in range(5):
        a=tau*j/5
        q=X*cos(a)+Y*sin(a)
        jewel('Petal',p+q*.122+Z*.137,.11,.368,pink,Z+q*1.12)
    bead(p+Z*.142,.091,lamp)

# Effie. A smiling glass frog and her enormous mother-of-pearl parcel.
install('MODEL-effie-eighty')
p=V((.18,.284,1.44))
for radius,d,m in [(1.15,0,red),(1.063,.099,pink),(.972,.166,sand)]:
    disk(p+F*d,radius,m,.247,23)
wire('Shell spiral',[at(p,cos(i*.43)*(.996-i*.03),sin(i*.43)*(.996-i*.03),.329)
                     for i in range(31)],.051,rose)
for i in range(21):
    a=i*tau/21
    bead(at(p,1.09*cos(a),1.09*sin(a),.15),.053,milk)
for s in sides:
    plate(at(p,s*.584,.64,.339),.161,.798,.044,red,.016)
    ball('Bow',at(p,.591+s*.192,.66,.389),(.271,.097,.139),rose,10,(0,-s*.61,0))
ball('Glass body',(0,-.196,.66),(.741,.52,.623),opal,16)
ball('Belly',(0,-.436,.65),(.531,.423,.49),pearl,13)
for s in sides:
    ball('Knee',(s*.69,-.07,.339),(.451,.331,.321),ocean,11,(0,-s*.38,0))
    for j in range(3):
        toe=(s*(.817+j*.159),-.349-j*.032,.064+j*.036)
        line('Webbed foot',(s*.654,-.11,.12),toe,.069,opal)
        bead(toe,.068,tide)
    sweep('Embrace',[(s*.56,-.256,.74),(s*.812,-.424,.507),(s*.601,-.73,.388)],
          [.136,.105,.097],opal,8)
    for j in range(3):
        finger=(s*(.387+j*.154),-.902,.341-.077*sin(j*pi/2))
        line('Finger',(s*.61,-.724,.396),finger,.035,ice,5)
        bead(finger,.054,tide)
ball('Cheeks',(0,-.501,1.198),(.943,.526,.494),opal,18)
ball('Throat',(0,-.686,1.088),(.774,.397,.291),pearl,15)
for s in sides:
    ball('Brow',(s*.471,-.506,1.55),(.408,.38,.388),opal,13)
    eye((s*.459,-.803,1.598),.274,gold)
    ball('Flush',(s*.631,-.912,1.288),(.142,.083,.071),pink,10)
    bead((s*.117,-1.019,1.349),.034,teal)
smile((0,-1.103,1.163),.377)

install('PROP-effies-island-ferry',cue='free',effect='across',value='true',by=.49)
for i in range(8):
    a=i*tau/8
    q=V((cos(a),.53*sin(a),0))
    jewel('Lily hull',q*1.038+.49*Z,.298,1.139,choose([green,olive,mint]),q+Z*.41)
for i in range(-3,4):
    p=V((i*.356,-.58,.529+.036*i*i))
    line('Arc of the bow',p,p-V((.093,.119,.277)),.036,gold)
    bead(p,.059,lamp)
oval('Thwart',(0,0,.64),1.13,.434,.141,gold)
oval('Hollow',(0,0,.726),1.02,.407,.091,teal)
for s in sides:
    lantern((s*1.48,0,.99),.65)

install('PROP-shoreline-tether')
for z,r,h,m in [(.192,.304,.39,steel),(.76,.116,.784,teal),(1.17,.226,.109,gold)]:
    barrel('Bollard',(0,0,z),r,h,m,n=10)
ring((0,-.131,1.141),.229,gold,.057,12)
for i in range(4):
    arc('Knot',(0,0,.53+.094*i),.169,.045,sand,n=9)
event('tied',(-1.99,1.27,.93),'free','retire')
wire('Painter',[(-.158,0,.01),(.229,0,-.235),(.641,0,.001)],.039,sand)
event('mail',(-.653,.79,1.13),'free','across',1.29)
packet(origin,.813)
event('wake',(0,.754,.61),'free')
for i in range(3):
    arc('Ripples',(-.338,-.12,-i*.105),.549+.138*i,.027,pearl,1.02*pi,1.95*pi,n=10,h=.232)
event('mooring',(-1.43,1.13,.974),'free','raise',.498)
jewel('Float',origin,.145,.511,pink)

install('PROP-address-coral')
turn('Growth socket',origin,[(0,.47),(.131,.571),(.419,.274),(.47,.38)],brass,14)
for i in range(6):
    x=(i-2.5)*.448
    h=1.86-.441*abs(x)+.141*(i%2)
    wire('Glass branch',[(0,0,.411),(x*.32,.022,.769),(x,-.171*(i%2),h*.713),(x,0,h)],.083,rose if i%2 else pink)
    for s in sides:
        wire('Twig',[(x,0,h*.811),(x+s*.149,0,h*.894),(x+s*.158,0,h*.949)],.043,pinkgem)
    jewel('Coral lantern',(x,0,h),.156,.349,ice)
    bead((x,-.116,h),.057,lamp)
lightwell((-1,-.392,1),1.09,pink)

install('PROP-site-ice-cavern')
for i in range(13):
    a=pi*i/12
    p=V((cos(a)*1.179,.09,sin(a)*1.471+.117))
    jewel('Amethyst geode',p,.384,1.38,choose(pride),X*cos(a)+Z*sin(a))
arc('Tunnel lip',(0,-.257,.127),.917,.062,lilac,0,pi,X,Z,17,1.31)
for i in range(5):
    block('Stile',(0,.218*i-.241,.066+.189*i),(1.38-i*.182,.265,.119),opal)

install('PROP-all-nodes-wind-chime')
p=Z*1.34
ring(p,1.202,gold,.069,27)
for i in range(7):
    x=(i-3)*.279
    a=1.164*sqrt(1-(x/1.164)**2)
    b=.698-.422*abs(x)
    line('String',at(p,x,a),at(p,x,b),.018,brass,4)
    line('Pearl tongue',at(p,x,b),at(p,x,-b),.081,[ice,lilac,pearl][i%3],8,end=.115)
    bead(at(p,x,-b-.122),.071,lamp)
wire('Chain',[at(p,0,1.221),at(p,0,1.538),at(p,-1.931,2.529)],.035,teal)

install('PROP-zone-compass-buoy')
p=Z*.997
disk(p,.947,brass,.321,24)
disk(p+F*.175,.864,depths,.08,24)
for i in range(16):
    a=i*tau/16
    bead(at(p,.789*cos(a),.789*sin(a),.224),.041,lamp)
for i,v in enumerate([X+U*.69,-X-U*.69]):
    jewel('Needle',p+F*.354+v*.31,.131,.759,rose if i else tide,v)
bead(p+F*.38,.153,gold)

install('PROP-source-travel-wardrobe')
barrel('Wardrobe',(0,0,.966),.229,1.93,teal,n=8)
for j in range(3):
    for s in sides:
        ball('Hinge leaf',(s*.326,0,.48+j*.519),(.493,.254,.221),[lilac,ice,pearl][j],10,(0,-s*.42,0))
    bead((0,-.258,.421+.519*j),.099,gold)
ring((0,0,1.842),.183,gold,.043,13)

install('PROP-global-cliff-lift')
for s in sides:
    wire('Suspension cable',[(s*.518,0,.28),(s*.413,0,1.353),(s*.377,1.14,1.659)],.028,gold)
arc('Cable guide',(0,1.14,1.659),.377,.045,brass,0,pi,X,U,n=12,h=.139)
turn('Gondola',origin,[(0,.248),(.43,.619),(.551,.623)],iris,9)
arc('Cap',Z*.568,.61,.052,pearl,n=12)
lantern((0,0,.981),1.04)

install('PROP-anycast-mirror-shoals')
for i in range(3):
    p=V(((i-1)*1.188,i%2*.194,.241+.173*(i%2)))
    for j,c in enumerate((lapis,gold,ice)):
        oval('Basin',p+.087*Z*j,.671-.049*j,.546-.053*j,.119,c,15)
    arc('Wake',p+.238*Z,.333,.022,milk,n=14)
    if i!=1:
        wire('Channel',[p,p-X*(i-1)*.69+Y*.284,p-X*(i-1)*1.1+Y*.15+Z*.167],.061,ice)

install('PROP-assignment-tide-chart')
p=Z*.841
disk(p,.798,teal,.28)
ring(p+F*.141,.748,gold)
for j in range(7):
    a=pi*(j/6+1)
    q=at(p,.512*cos(a),.512*sin(a),.176)
    disk(q,.103,ice)
plate(at(p,0,.249,.134),1.032,.342,.19,gold)
plate(at(p,0,.249,.248),.911,.249,.071,indigo)

# Andi is a portrait subject at this stop. The rose figure and the empty
# hood beside the conch are local carvings with no independent model count.
frame('andi',(5.424,3.651,2.141))
ball('Gill ruff',origin,(.618,.41,.487),pink,14)
ball('Chin',V((0,-.21,-.127)),(.482,.31,.243),milk,12)
for s in sides:
    eye((s*.258,-.35,.091),.139,iris)
    for j in range(3):
        p=V((s*(.894+.118*sin(j*pi*.5)),0,(j-1)*.419))
        sweep('Branching gill',[(s*.44,0,.02),p*.79,p],[.096,.08,.056],rose,7)
        for t in sides:
            line('Feather',p*.761,p*.928+Z*.127*t,.038,pinkgem,5)
        bead(p,.061,lily)
    wire('Paw',[(s*.24,0,-.26),(s*.441,0,-.617),(s*.531,0,-.568)],.076,pink)
smile(V((0,-.542,-.081)),.174)

install('PROP-loopback-nautilus')
p=Z*.984
disk(p,.917,red,.266,21)
disk(p+F*.156,.838,sand,.109,21)
wire('Spiral',[at(p,cos(i*.32)*(.799-i*.018),sin(i*.32)*(.799-i*.018),.267) for i in range(44)],.068,rose)
for i in range(12):
    a=i*tau/12
    bead(at(p,.894*cos(a),.894*sin(a),.187),.045,lamp)

install('PROP-nils-unfilled-flask')
p=Z*1.114
ring(p,.828,ice,.082)
ring(p,.669,opal,.053)
barrel('Spout',Z*.257,.206,.51,brass,n=12,end=.122)
jewel('Stopper',Z*2.051,.192,.521,gold)
frame('nil',base('PROP-nils-unfilled-flask')+Z*1.114)
wire('Empty hood',[at(origin,.473*cos(i*pi/12),.584*sin(i*pi/12),.07) for i in range(13)],.078,lilac)
for s in sides:
    bead(V((s*.179,-.108,.095)),.083,lily)
    wire('Hem',[(s*.471,0,0),(s*.418,0,-.311),(s*.231,0,-.485),(s*.087,0,-.331)],.057,lilac)
