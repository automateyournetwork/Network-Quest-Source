# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Gates of Hexadecimal · The antlers of the mountain. See dominion.py."""
start((1.15,-1.36),{
    'gate':(-.65,-.89,695,500,0,3.45,1.69,4.24,4.94),
    'steps':(-3.61,-1.12,487,500,-4.26,2.36,1.39,3.83,3.47),
    'colonel':(4.31,-1.28,895,500,4.27,2.99,1.78,4.07,4.42),
    'key':(-6.44,-1.08,290,500,-8.02,4.28,2.79,2.98,2.32),
    'prefix':(-8.54,-.63,90,500,-7.97,1.61,1.21,2.89,1.93),
    'privacy':(7.71,-1.36,1098,500,7.98,2.86,1.94,3.03,4.51)
})

frame('split_mountain',exposure=.8)
for s in sides:
    for i in range(18):
        x=rand(3.54,10.88)
        p=V((s*x,rand(7.02,8.79),rand(-.68,.62)))
        jewel('Exposed quartz',p,rand(.4,1.13),rand(3.45,7.41),choose(lagoon),Z+s*X*rand(.06,.35))
    for i in range(8):
        p=V((s*(2.85+i*.42),6.23,.42+i*.126))
        jewel('Sunward splinter',p,rand(.34,.55),rand(3.5,5.68),choose([amethyst,indigo,blue]),Z+s*X*.39)
    for x in [4.33,8.04]:
        p=V((x*s,3.95,.26))
        turn('Glacier',p,[(-4,.061),(-1.1,1.52),(-.16,1.72),(0,1.41)],blue,7)
        balcony(p,1.78,1.18,colour=amethyst)
frame('moon_balcony')
balcony((0,3.58,.65),2.05,1.26,.54)
for x in (-7.98,-4.34,-.18,2.86,4.87,7.98):
    p=V((x,1.62,.13))
    balcony(p,1.68 if x<1 else 1.16,.78,.44,lapis)
for s in sides:
    lantern((2.48*s,2.66,2.18),1.59)
    lightwell((2.48*s,2.06,2.18),1.34,ice)
    line('Staff',(2.48*s,2.66,-.28),(2.48*s,2.66,1.9),.089,teal)
    for row in [1.22,1.47,1.66]:
        barrel('Lamp coil',(2.48*s,2.66,row),.119,.043,gold,n=9)

install('PROP-horned-rune-gate')
for s in sides:
    for i in range(8):
        x=s*(.89+i*.268)
        a=V((x,0,.15))
        b=V((s*(1.29+i*.325),0,3.46-.131*i))
        jewel('Horn of the gate',(a+b)/2,.204,(b-a).length,choose([ocean,opal,blue,amethyst]),b-a)
        line('Golden rib',a-Y*.187,b-Y*.068,.017,gold,4)
        bead(b,.073,ice)
    wire('Gilt fan heel',[(s*.51,-.28,.24),(s*2.42,-.28,.39),(s*3.56,-.28,1.23)],.106,brass)
    wire('Threshold',[(s*1.09,-.36,.21),(s*1.09,-.36,3.05),(s*.6,-.36,3.302),(0,-.36,3.577)],.078,gold)
frame('suspended_portal')
for s in sides:
    p=V((s*1.03,3.21,.71))
    turn('Pivot',p,[(0,.17),(.37,.21),(1.12,.14),(1.42,.19)],teal,8)
    for i in range(3):
        disk(p+V((0,-.18,.38+i*.4)),.14,gold)
        star(p+V((0,-.24,.38+i*.4)),.112,snow)
for s,key in ((-1,'west'),(1,'east')):
    event(key+'_bolt',(s*.46,1.51,1.12),'open','across',s*.92)
    plate(origin,.93,.81,.2,teal,.054)
    for row in [-.35,.35]:
        plate(U*row+F*.12,.98,.051,.066,gold,.006)
    for i in range(3):
        jewel('Sea pearl',(i-1)*X*.264+F*.12,.108,.49,pearl,U)
event('restored',(0,1.47,1.09),'open')
star(origin,.44,tide,8)
disk(F*.045,.171,lamp)
event('letter_seal',(0,1.08,1.851),'open','raise',.56)
packet(origin,.68)

# Hector is an upstanding stag. His forelegs are bent, hind hooves planted.
install('MODEL-hexadecimal-hector-the-sixteen-horned-stag')
ball('Haunches',(0,.16,.83),(.52,.5,.68),indigo,17)
ball('Winter ruff',(0,0,1.38),(.556,.48,.69),amethyst,16)
ball('Bib',(0,-.272,1.24),(.35,.278,.585),milk,13)
for s in sides:
    sweep('Hind leg',[(s*.33,.18,.81),(s*.47,.26,.51),(s*.39,.1,.16)],[.22,.168,.12],indigo,8)
    barrel('Hoof',(s*.39,.048,.106),.168,.208,steel,n=8,end=.126)
    barrel('Anklet',(s*.39,.078,.23),.141,.065,gold,n=8)
    sweep('Dancing foreleg',[(s*.42,.01,1.38),(s*.71,-.16,1.16),(s*.89,-.25,1.47)],[.18,.116,.104],indigo,8)
    line('Cuff',(s*.82,-.21,1.36),(s*.87,-.22,1.46),.137,gold,8)
    line('Front hoof',(s*.86,-.23,1.46),(s*.98,-.28,1.62),.136,steel,8)
    ball('Ear',(s*.746,-.031,2.33),(.391,.142,.167),indigo,11,(0,-.48*s,0))
    ball('Inner ear',(s*.778,-.127,2.375),(.239,.075,.103),lilac,10,(0,-.48*s,0))
    wire('Beam',[(s*.23,.043,2.43),(s*.74,.081,2.71),(s*1.52,.04,2.75),(s*1.82,.05,2.61)],.071,gold)
    for i in range(8):
        x=s*(.386+i*.196)
        a=V((x,.037,2.545+.184*sin(i*.345)))
        b=V((s*(.446+i*.219),.004,3.83-.91*(i/7)**2))
        jewel('Tine '+str(i+(8 if s>0 else 0)),(a+b)/2,.092,(b-a).length,ice if i%2 else tide,b-a,4)
        bead(a,.075,brass)
        bead(b,.043,lightning)
ball('Forehead',(0,-.135,2.04),(.702,.538,.624),indigo,20)
ball('Pearl blaze',(0,-.507,2.02),(.268,.209,.487),snow,13)
ball('Velvet muzzle',(0,-.606,1.769),(.425,.317,.323),milk,16)
for s in sides:
    eye((s*.315,-.569,2.138),.19,aqua)
    for j in range(3):
        bead((s*(.45+j*.06),-.56+j*.029,1.91+j*.039),.029,pink)
ball('Nose',(0,-.908,1.909),(.185,.091,.102),ink,11)
smile((0,-.919,1.754),.197)
jewel('Star opal',(0,-.53,2.438),.097,.32,tide,U)
wire('Collar',[(-.39,-.28,1.314),(0,-.594,1.162),(.39,-.28,1.314)],.055,red)
disk((0,-.63,1.146),.126,gold)
star((0,-.691,1.146),.099,lamp)

# The same sixteen line cuts and hex letter segments as W21/lagoon.py.
# The whole four-by-four book, including each pair, belongs to Use rune key.
frame('cipher_lectern')
p=base('PROP-nibble-kaleidoscope')
balcony(p,1.53,.83,.29)
barrel('Post',p-Z*.71,.21,1.29,teal)
install('PROP-nibble-kaleidoscope')
for i in range(4):
    plate(V(((i-1.5)*.62,0,1.23)),.635,2.37,.212,[gold,opal,lilac,brass][i],.032)
plate(V((0,-.106,1.22)),2.41,2.207,.068,ink)
glyphs=['06354','1437','036852','025463','603582','260548','2065830','0275',
        '1473058','652074','60725','0124786','276081','136458','286745','036274']
bits=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg',
      'abcefg','cdefg','adef','bcdeg','adefg','aefg']
seg=dict(zip('abcdefg',['02','25','58','68','36','03','35']))
scene['alphabet']=json.dumps(dict(zip('0123456789abcdef',glyphs)))
for i,cut in enumerate(glyphs):
    p=at((0,-.1,1.22),(i%4-1.5)*.581,(1.5-i//4)*.522,.088)
    plate(p,.539,.475,.044,depths,.009)
    for k in [0,1]:
        def point(a):
            return at(p,(k-.5)*.255+(int(a)%3-1)*(.095 if k else .072),(1-int(a)//3)*.151,.041)
        for a,b in (zip(cut,cut[1:]) if k else [seg[j] for j in bits[i]]):
            line(('Rune ' if k else 'Digit ')+format(i,'x'),point(a),point(b),.015,tide if k else lamp,5)

install('PROP-prefix-meridian')
oval('Stand',(0,0,.091),1.423,.579,.18,teal)
arc('Polar arch',(0,0,.19),1.23,.081,gold,0,pi,X,U,28,1.78)
for s in sides:
    for i in range(8):
        x=s*(.121+.131*i)
        for j in range(8):
            p=at((x,0,.211),0,.129*j,.05)
            disk(p,.051,ice if s<0 else lilac,.066,4)
jewel('Meridian',Z*1.03,.059,1.88,lamp,U)
star(V((0,-.38,1.876)),.142)

install('PROP-hextet-stepping-stones')
line('Cord',(-1.98,0,.53),(1.98,0,.53),.042,gold)
for i in range(8):
    p=V(((i-3.5)*.49,0,.537))
    plate(p,.417,.85,.37,amethyst,.074)
    plate(p+F*.181,.33,.691,.07,ocean,.027)
    jewel('Faceted step',p+F*.265,.154,.481,choose([pearl,ice]),U)
# Eight resting gems descend onto the common sight line once the gate opens.
for i in range(8):
    p=base('PROP-hextet-stepping-stones')+(i-3.5)*X*.49-Y*.29+Z*(1.14+i%2*.173)
    event('align_'+str(i),p,'open','raise',-.68-i%2*.173)
    jewel('Index lamp',origin,.075,.17,lamp,U)
install('PROP-longest-night-sash')
for s in sides:
    barrel('Ribbon post',(s*1.412,0,.77),.09,1.48,brass,n=9)
    bead((s*1.412,0,1.54),.129,gold)
    wire('Fringe',[(s*1.395,0,1.27),(s*1.32,-.08,.76),(s*1.51,0,.38)],.117,rose)
for j in range(5):
    wire('Silk',[(x*.28,0,.78+.017*x*x+j*.075) for x in range(-5,6)],.055,gold if j in (0,4) else lilac)
disk((0,-.17,.96),.278,gold)
disk((0,-.231,.96),.216,ink)
star((0,-.29,.96),.162,lily,6)

install('PROP-colonels-fainting-sofa')
block('Chaise',(0,0,.423),(2.94,1.18,.426),red,.126)
block('Cushion',(0,-.11,.681),(2.84,1.08,.196),pink,.067)
for s in sides:
    barrel('Scroll',(s*1.436,0,.631),.187,1.141,lilac,Y,10)
    disk((s*1.436,-.604,.631),.129,gold)
    for t in sides:
        barrel('Leg',(s*1.19,.372*t,.16),.079,.32,brass,n=8)
for i in range(12):
    bead(((i-5.5)*.223,-.613,.441),.037,lamp)
for s in sides:
    p=V((s*1.34,.39,.66))
    sweep('Couch scroll',[p,p+s*X*.17+Z*.128,p+s*X*.23+Z*.281,p+s*X*.076+Z*.376],[.094,.093,.082,.068],gold,8)
    bead(p+s*X*.076+Z*.376,.12,lilac)

install('MODEL-colonel-colon',cue='faint',effect='turn',value='true',by=.87)
ball('Officer',(0,0,1.07),(.343,.314,.696),iris,11)
for s in sides:
    wire('Shin',[(s*.128,0,.71),(s*.447,-.146,.38),(s*.32,0,.088)],.062,lilac)
    ball('Polished shoe',(s*.3,-.049,.072),(.147,.191,.077),ink,8)
    wire('Bent arm',[(s*.249,0,1.35),(s*.64,0,.943),(s*.32,-.26,.791)],.059,lilac)
    bead((s*.32,-.26,.791),.099,milk)
    ball('Epaulette',(s*.365,0,1.34),.169,pearl,10)
    wire('Feelers',[(s*.19,0,1.98),(s*.35,0,2.48),(s*.51,0,2.58)],.033,lilac)
    bead((s*.51,0,2.58),.062,gold)
ball('Colonel',(0,-.047,1.839),(.468,.358,.453),lilac,13)
for s in sides:
    eye((s*.202,-.324,1.94),.127,amethyst)
    wire('Waxed moustache',[(0,-.435,1.79),(s*.256,-.446,1.69),(s*.464,-.386,1.758)],.055,ink)
barrel('Cap',(0,-.03,2.22),.35,.19,indigo,n=11,end=.43)
oval('Peak',(0,-.249,2.15),.396,.311,.075,gold)
for i in range(2):
    bead((0,-.31,1.074+i*.224),.085,milk)

install('PROP-case-polishing-wheel')
for rad,m in ((.73,gold),(.661,teal),(.489,ice),(.345,blue)):
    disk((0,-.37*(1-rad),.863),rad,m)
for i in range(10):
    bead(at((0,0,.863),.568*cos(i*tau/10),.568*sin(i*tau/10),.248),.064,pearl)
star((0,-.36,.87),.239,gold,7)
install('PROP-leading-zero-scraper')
plate((0,0,.521),2.06,.887,.43,lapis,.047)
for i in range(4):
    plate(((i-1.5)*.469,-.261,.533),.388,.49,.097,opal)
plate((0,-.367,.278),2.11,.142,.151,pearl)

install('PROP-insertion-comb-gate')
for s in sides:
    plate((s*.883,0,.172),1.035,.326,.52,gold)
    for i in range(3):
        jewel('Comb tooth',(s*(.555+i*.336),0,.728),.159,1.127,opal if i%2 else ice)
install('PROP-bit-inversion-pearl')
for i in range(8):
    p=V(((i-3.5)*.342,0,.419))
    ring(p,.124,gold,.027,9)
    if i==0: ball('Bit',p,.115,pearl,9)
frame('opal_stem')
p=base('PROP-privacy-chrysalis')
balcony(p,1.12,.679)
barrel('Stem',p-Z*.527,.148,1.049,teal)
install('PROP-privacy-chrysalis')
for i in range(3):
    x=(i-1)*.572
    p=V((x,0,1.189+.29*(i%2)))
    jewel('Pupa',p,.409,2.117,[ice,lilac,pearl][i],Z+X*x*.29)
    for s in sides:
        wire('Shell',[p+V((s*.489*sin(pi*j/9),-.16,-1.156*cos(pi*j/9))) for j in range(10)],.037,gold)
    bead(p-Y*.429,.138,lightning)

install('PROP-twin-address-reflecting-pool')
for s in sides:
    p=X*(.96*s)
    for z,w,m in [(.15,.946,bronze),(.28,.913,gold),(.32,.851,ocean)]:
        oval('Half pool',p+Z*z,w,w*.72,.14,m,20)
    for i in range(64):
        a=tau*i/64
        v=X*cos(a)+Y*.72*sin(a)
        line('Etched bit',p+.731*v+.403*Z,p+.86*v+.403*Z,.013,ice,4)
