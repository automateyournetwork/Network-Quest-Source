# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from workshop import *
assert room=='W02'

prop('surveyors-folding-fence','Alternating pegged crossrails between square markers. Each corner carries a copper rule.')
for i in range(7):
    x=(i-3)*.487
    y=.134 if i%2 else -.216
    block('Square oak stop',(x,y,.594),(.153,.166,1.188),oak,.017)
    block('Peg head',(x,y,1.179),(.201,.213,.145),honey,.016)
    barrel('Copper cap',(x,y,1.277),.114,.085,brass,n=4,end=.026)
    for z in (.298,.957):
        block('Ferrule',(x,y,z),(.178,.19,.114),iron,.009)
        rivet((x,y-.108,z),.043)
    if i<6:
        for z in (.267,.987):
            beam('Crossing rail',(x,y,z),(x+.487,-.082-y,1.254-z),.104,.098,honey if z>.4 else oak)
        rivet((x+.244,-.11,.612),.057)
        for j in range(3):
            ball('Clipped box',(x+.104+j*.134,.263,.488+j*.057),(.167,.231,.384),moss if j%2 else leaf,8)
    if i in (0,6):
        for j in range(4):
            block('Calibration',(x,y-.092,.464+j*.092),(.104,.019,.028),ivory)
for s in sides:
    block('Gate shoe',(s*1.466,-.222,.067),(.273,.37,.134),teal,.016)
    with joint('locking_pin_'+str(s),(s*1.433,-.372,.964),'phase','raise',.142,'fences'):
        barrel('Latch',(0,0,0),.039,.268,gold,n=8)
        ball('Catch',(0,0,.144),.062,red,8)

prop('burrow-census-oven','Three arched burrow doors set into a kiln, soot marks, dark smoke cap and census chalkboard.')
barrel('Kiln footing',(0,0,.098),.716,.196,grout,n=18,end=.688)
ball('Clay dome',(0,.048,.548),(.84,.674,.542),clay,18)
ball('Upper kiln',(0,.093,.873),(.62,.519,.446),rust,14)
barrel('Flue',(0,.142,1.322),.142,.357,ebony,n=10)
barrel('Chimney cap',(0,.142,1.489),.22,.118,clay,n=10)
barrel('Flue opening',(0,.142,1.553),.164,.016,ink)
for x,y,z,r in ((-.359,-.528,.223,.227),(.359,-.528,.223,.227),(0,-.396,.792,.194)):
    pts=[(x-r,z),(x+r,z)]+[(x+r*cos(i*pi/10),z+.184+r*sin(i*pi/10)) for i in range(11)]
    board('Arched door',pts,y,.138,ebony,.014)
    arc('Clay arch',(x,y-.091,z+.184),r,.053,stone,0,pi,X,Z,15)
    for s in sides: barrel('Jamb',(x+s*r,y-.088,z+.095),.05,.211,honey,n=8)
    for j in range(-1,2):
        block('Burn mark',(x+j*.072,y-.078,z+.164),(.035,.062,.18),coal,.007)
    rivet((x+r*.517,y-.118,z+.137),.037)
block('Slate',(0,-.661,.381),(.392,.074,.261),iron,.028)
digit('100',0,-.707,.372,.142,paper)
for i in range(4): line('Tally',(.357+i*.073,-.368,.808),(.432+i*.073,-.37,1.003),.017,coal,5)
line('Fifth mark',(.342,-.384,.937),(.631,-.384,.834),.02,coal,5)

prop('reed-nursery','Woven nest rack between two heron heads, three willow cradles and pale blue eggs.')
for j in range(3):
    y=(j-1)*.219
    barrel('Float',(0,y,.113),.113,2.37,honey if j!=1 else oak,X,n=8)
for s in sides:
    x=s*1.079
    for j in (-1,1): block('Lashing',(x+j*.046,0,.184),(.056,.722,.099),brass,.008)
    sweep('Heron neck',[(x,0,.21),(x+s*.098,0,.492),(x+s*.131,0,.692),(x-.061*s,0,.92),(x-.072*s,0,1.164)],
          [.077,.094,.068,.061,.068],ivory,9)
    ball('Carved head',(x-.123*s,0,1.203),(.186,.098,.124),paper,10)
    line('Beak',(x-.261*s,0,1.198),(x-.584*s,0,1.134),.078,gold,7,.005)
    disk('Eye',(x-.153*s,-.094,1.23),.043,ink,.034,10)
    sweep('Heron crest',[(x-.073*s,.012,1.281),(x+.06*s,.012,1.34),(x+.171*s,.012,1.27)],.033,teal)
    for j in range(4):
        a=(s*(.838+j*.088),.28,.187)
        line('Reed',a,(a[0]-s*(.241-j*.068),.283,.932-.089*j),.039,moss,5,.008)
for i in (-1,0,1):
    p=V((i*.629,-.092,.312))
    barrel('Bowl',p,.221,.19,oak,n=12,end=.303)
    for j in range(3): arc('Braid',p+Z*(j*.052),.264+j*.022,.029,ivory if j%2 else honey,n=14)
    for j in range(6):
        a=j*tau/6
        line('Withy',p+V((cos(a)*.234,sin(a)*.234,-.078)),p+V((cos(a+.24)*.32,sin(a+.24)*.32,.127)),.021,brass,5)
    for j in range(3):
        a=j*tau/3
        ball('Egg',p+V((cos(a)*.13,sin(a)*.115,.198)),(.107,.105,.164),aqua if j%2 else paper,8)
block('Nest tag',(0,-.453,.291),(.366,.083,.239),teal,.023)
digit('50',0,-.519,.291,.158,glint)

prop('millrace-carousel','Four little millhouses and eight paddles orbit a spoke wheel. A carved vole watches the sluice.')
p=V((-.223,-.016,.891))
block('Mill race',(-.013,0,.081),(2.191,.945,.162),teal,.037)
block('Creek',(-.011,0,.177),(2.068,.75,.049),water,.022)
for s in sides:
    beam('Strut',(-.217+s*.602,.257,.113),(-.216,.26,.912),.126,.129,oak)
    sweep('Spindrift',[(x,-.437,.179+.027*sin(x*11+s)) for x in [s*(.071+j*.104) for j in range(9)]],.026,aqua)
with joint('mill',p,'phase','turn',-.347,'quilt'):
    wheel((0,0,0),.712,honey,8)
    for j in range(8):
        a=j*tau/8
        x,z=.731*cos(a),.731*sin(a)
        block('Paddle',(x,0,z),(.124,.478,.192),jade,.014,(0,-a,0))
        if j%2: continue
        block('Millhouse',(x,-.244,z),(.246,.179,.157),ivory,.012)
        board('Red gable',[(x-.152,z+.06),(x+.152,z+.06),(x,z+.186)],-.241,.242,red,.009)
        block('Portal',(x,-.339,z-.017),(.077,.035,.109),ebony,.007)
disk('Hub plate',p-Y*.173,.184,teal,.154)
digit('25',p.x,p.y-.261,p.z,.154,paper)
ball('Carved vole',(.816,-.107,.402),(.244,.211,.252),honey,11)
ball('Vole head',(.803,-.144,.697),(.264,.224,.231),oak,11)
ball('Snout',(.61,-.277,.693),(.132,.134,.108),ivory,8)
for s in sides:
    disk('Felt ear',(.803+s*.167,-.168,.851),.108,honey,.136)
    disk('Ear centre',(.803+s*.167,-.241,.851),.06,ruby,.023)
disk('Eye',(.73,-.358,.744),.055,ink)
rivet((.716,-.39,.766),.018,paper)
ball('Nose',(.497,-.32,.684),.052,ink,8)
sweep('Curl',[(.926,-.02,.342),(1.062,-.086,.369),(1.07,-.103,.488)],.033,ivory)

prop('orchard-nesting-press','Paired screws with a wren-hole gable, nesting drawers, slatted base and an apple for the handle.')
block('Press',(-.036,0,.077),(1.711,.821,.154),oak,.038)
for s in sides:
    x=s*.676
    block('Upright',(x,0,.612),(.123,.629,.944),honey,.019)
    block('Iron brace',(x,0,.968),(.178,.736,.156),iron,.014)
    beam('Bargeboard',(0,0,1.403),(s*.86,0,1.002),.084,.731,clay,.012)
    rivet((x,-.383,.972),.046)
    for j in range(2):
        z=.262+j*.213
        block('Nest drawer',(s*.282,-.039,z),(.531,.641,.196),honey if j else brass,.021)
        disk('Pull',(s*.282,-.374,z),.063,teal,.038)
        rivet((s*.282,-.399,z),.026)
    barrel('Screw',(s*.332,0,.886),.067,.636,iron,n=10)
    for i in range(4): barrel('Thread',(s*.332,0,.683+i*.087),.081,.032,gold,n=10)
block('Crosshead',(0,0,.611),(1.227,.687,.074),teal,.018)
board('Wren gable',[(-.771,1.016),(.771,1.016),(0,1.407)],0,.645,stone,.018)
disk('Nest hole',(0,-.333,1.178),.106,ink,.094)
barrel('Perch',(0,-.37,1.051),.023,.201,honey,Y,n=8)
block('Census tag',(0,-.396,.416),(.311,.087,.296),teal,.014)
digit('10',0,-.448,.419,.161,paper)
ball('Apple',(.466,-.057,1.292),(.119,.125,.105),red,9)
line('Stalk',(.472,-.055,1.359),(.531,-.054,1.47),.019,oak)
ball('Leaf',(.56,-.041,1.43),(.077,.049,.034),leaf,8)


prop('two-bank-footbridge','Two opposing stone boot sockets, a suspended rope handrail and loose brass heel over zero.')
for s in sides:
    block('Abutment',(s*1.097,0,.148),(.477,1.38,.296),grout,.039)
    block('Boot slab',(s*.931,0,.384),(.756,1.38,.261),ivory,.031)
    toe=[(-.34,-.119),(-.291,-.234),(-.133,-.242),(.014,-.164),(.105,-.168),(.109,.126),(-.033,.131),(-.167,.226),(-.296,.2),(-.34,.118)]
    for profile in (toe,[(.154,-.167),(.299,-.183),(.337,.136),(.175,.141)]):
        for k,z,m in [(1.08,.522,brass),(.93,.536,ink)]:
            board('Sole recess',[(s*(.947+x*k),-.111+y*k) for x,y in profile],z,.027,m,.006,'Z')
    if s>0:
        with joint('heel_plate',(1.185,-.088,.557)):
            block('Loose heel',(0,0,0),(.146,.318,.024),brass,.009)
            for yy in (-.104,.104): barrel('Screw',(0,yy,.017),.022,.013,glint,n=8)
            arc('Number underneath',(0,0,-.015),.038,.008,gold,n=10,h=.088)
    for j in range(3):
        block('Tread',(s*(.818+.083*j),-.147,.552),(.034,.201,.016),slate,.004)
    for j in range(2):
        x=s*(.393+j*.818)
        barrel('Bollard',(x,.556,.616),.081,.791,oak,n=8)
        barrel('Cap',(x,.556,1.043),.115,.082,brass,n=8)
        rivet((x,.475,.932),.045)
for j in range(-2,3):
    block('Keystone',(j*.217,0,.401),(.215,1.349,.228),stone if j%2 else ivory,.014)
    star('Chevron',j*.217,-.683,.419,.067,brass)
sweep('Lanyard',[(i*.122,.551,.951-.144*abs(sin(i*.305))) for i in range(-10,11)],.041,honey)
# The separate T167 heel rosette still carries the discovery hit.
with joint('bank_pin',(0,.553,.762),'phase','raise',.135,'bridge'):
    disk('Two ends',(0,0,0),.174,teal,.127)
    for s in sides: rivet((s*.066,-.072,0),.044,glint)

prop('cottage-weathercock','Tin rooster and feathered vane. The bronze megaphone opens for the cottage question.')
barrel('Roof cone',(0,0,.116),.196,.232,copper,n=8,end=.062)
barrel('Spindle',(0,0,.422),.045,.439,iron)
beam('Wind arrow',(-.489,0,.388),(.537,0,.388),.054,.031,brass)
board('Wind pointer',[(.633,.393),(.417,.269),(.417,.511)],-.034,.06,gold)
for j in range(4):
    sweep('Curled feather',[(-.104,0,.678),(-.348,.049,.672+j*.078),(-.538,.077,.86+j*.106),(-.619,.096,.702+j*.084)],[.102,.091,.065,.018],jade if j%2 else teal,8)
ball('Gilt body',(-.029,0,.73),(.369,.21,.247),copper,12)
ball('Wing',(-.103,-.145,.736),(.224,.094,.154),gold,10,(0,.304,0))
ball('Tin head',(.202,-.029,1.013),(.177,.179,.199),gold,12)
disk('Eye',(.258,-.199,1.08),.046,ink,.041,10)
rivet((.27,-.225,1.095),.016,paper)
for j in range(3):
    ball('Comb',(.11+j*.088,0,1.199),(.067,.062,.114-.022*j),red,8,(0,-.191,0))
ball('Wattle',(.337,-.118,.914),(.049,.045,.084),ruby,8)
with joint('beak',cue='phase',effect='retire',value='cottage'):
    line('Talking beak',(.339,-.055,1.009),(.611,-.138,.956),.094,ivory,7,.008)
with joint('call',cue='phase',effect='reveal',value='cottage'):
    v=V((.463,-.872,.152)).normalized()
    p=V((.484,-.33,1.031))
    line('Megaphone',p-v*.34,p,.064,copper,14,.21)
    barrel('Rolled edge',p,.223,.042,gold,v,18)
    barrel('Opening',p+v*.03,.177,.029,ebony,v,18)
    barrel('Diaphragm',p+v*.053,.077,.03,red,v,12)

prop('slashs-scythe','Two brass depth pegs support a pivoted blade, sharpened from root to point.')
block('Footing',(0,0,.058),(1.321,.494,.116),iron,.028)
for x,h in [(-.372,.472),(.388,1.111)]:
    barrel('Depth peg',(x,0,h/2),.053,h,brass,n=8)
    for j in range(3):
        barrel('Setting',(x,0,h-.08*j),.069,.035,glint,n=8)
    disk('Lock pin',(x,-.088,h),.097,iron)
    rivet((x,-.123,h),.054)
beam('Long haft',(-.623,-.051,.238),(.493,-.051,1.242),.118,.113,oak,.017)
beam('Grip',(-.606,-.051,.241),(-.449,-.051,.388),.135,.132,teal,.021)
with joint('reaping_edge',(.432,-.068,1.224)):
    board('Blade',[(-.102,-.018),(-.349,.053),(-.72,.063),(-.943,-.01),(-1.089,-.184),(-.979,.068),(-.743,.197),(-.442,.239),(-.164,.206),(.131,.097),(.103,-.08)],0,.123,steel,.016)
    sweep('Keen edge',[(x,-.061,z) for x,z in [(-.076,-.012),(-.361,.064),(-.704,.073),(-.924,.007),(-1.071,-.144)]],.016,paper)
    disk('Hinge',(0,-.079,0),.102,copper,.061)
    rivet((0,-.124,0),.052)

prop('census-seed-sorter','Three brass-buttoned seed drawers, one angled return chute and a ceramic hopper with a crank.')
block('Base',(-.037,0,.061),(.919,.733,.122),iron,.037)
block('Cabinet',(-.092,.017,.485),(.605,.568,.805),teal,.028)
for j in range(3):
    z=.24+j*.239
    block('Drawer',(-.111,-.269,z),(.494,.127,.193),honey,.019)
    disk('Pull',(-.123,-.345,z),.059,brass,.063)
    rivet((-.126,-.384,z),.027,paper)
    for k in range(j+1): rivet((-.023+k*.041,-.344,z),.016,glint)
sweep('Ceramic return',[(.172,.071,.887),(.314,.031,.74),(.31,0,.46),(.417,-.178,.355)],.099,ivory,9)
barrel('Hopper',(-.081,.012,1.089),.129,.434,jade,n=16,end=.369)
arc('Slip line',(-.081,.012,1.15),.267,.019,paper,n=16)
arc('Lip',(-.081,.012,1.303),.373,.039,gold,n=16)
barrel('Grain',(-.081,.012,1.301),.352,.024,oak,n=14)
for j in range(10):
    a=j*tau/10
    ball('Kernel',(-.081+.225*cos(a),.017+.212*sin(a),1.343),(.053,.079,.081),leaf if j%2 else ivory,7)
line('Crank',(.194,-.108,.879),(.403,-.108,.879),.049,iron)
beam('Arm',(.406,-.108,.874),(.406,-.108,1.114),.072,.055,brass)
barrel('Grip',(.406,-.179,1.119),.061,.206,red,Y,n=9)

prop('boundary-plumb-bob','Two-toned knotted cord ending in a pointed limestone weight aligned to a graduated dial.')
barrel('Dial',(0,0,.049),.313,.098,iron,n=12)
barrel('Scale',(0,0,.097),.252,.031,gold,n=16)
for j in range(8):
    a=j*tau/8
    line('Dial tick',(.148*cos(a),.148*sin(a),.118),(.231*cos(a),.231*sin(a),.118),.012,ink,5)
barrel('Plumb frame',(0,.249,.78),.052,1.413,teal,n=8)
beam('Crossarm',(0,.282,1.475),(0,-.153,1.475),.067,.081,brass)
ring('Suspension',(0,-.086,1.403),.113,.025,gold,12)
with joint('plummet',(0,-.066,1.361),'phase','turn',-.081,'fences'):
    line('Cord',(0,0,0),(0,0,-.671),.021,honey)
    for j in range(6):
        ball('Binary knot',(0,0,-.112-j*.081),.047,ivory if j in (1,2,5) else red,7)
    barrel('Shoulder',(0,0,-.691),.242,.196,stone,n=8,end=.071)
    barrel('Weight',(0,0,-.98),.012,.398,ivory,n=8,end=.251)
    barrel('Belt',(0,0,-.808),.259,.067,brass,n=8)
    star('Index',0,-.251,-.813,.075,glint)

prop('fallow-field-quilt','A draped patchwork, hand-sewn diamonds, a scalloped hem and a curled corner that lifts at the survey.')
def drape(x,y):
    return .462+y*.373+.033*cos(3.33*x)+.076*abs(x/1.49)**4
for j in range(4):
    for i in range(6):
        x0,y0=(i-3)*.483,(j-2)*.413
        x,y=x0+.242,y0+.2065
        corners=[(x0,y0),(x0+.483,y0),(x0+.483,y0+.413),(x0,y0+.413)]
        c=(i+j)%4
        verts=[(a,b,drape(a,b)+z) for z in (-.055,0) for a,b in corners]
        mesh('Sewn patch',verts,[(3,2,1,0),(4,5,6,7)]+stage.panels(4,2),[ruby,teal,ivory,jade][c],bevel=.008)
        for s in sides:
            line('Purl stitch',(x-.097,y+s*.093,drape(x,y+s*.093)+.018),(x+.097,y-s*.093,drape(x,y-s*.093)+.018),.017,glint if c!=2 else red,6)
        if j==0:
            for s in sides:
                a=x+s*.111
                ball('Scallop',(a,-.783,drape(a,-.783)-.044),(.139,.124,.084),gold,8)
for s in sides:
    sweep('Edge cord',[(1.457*s,y,drape(s*1.457,y)) for y in [-.811,-.424,.022,.468,.811]],.043,honey,7)
for j in range(7):
    x=(j-3)*.483
    h=drape(x,0)-.053
    block('Needle rest',(x,0,h/2),(.076,.064,h),oak,.011)
with joint('lifted_corner',(1.449,-.706,.246),'phase','turn',-.427,'quilt'):
    fold=[(0,0,0),(-.45,.414,.073),(-.542,.04,.211),(-.325,-.108,.244),(-.071,-.066,.188)]
    mesh('Turned damask',[(x,y,z+dz) for dz in (-.013,0) for x,y,z in fold],stage.panels(5,2)+[(4,3,2,1,0),(5,6,7,8,9)],ruby)
    sweep('Corner braid',[(0,0,0),(-.082,-.065,.194),(-.327,-.108,.25),(-.54,.041,.214)],.028,glint)

prop('lonely-gatepost','A single carved house niche with a slash and 32 on a dark plate.')
block('Footing',(0,0,.081),(.784,.677,.162),grout,.046)
board('Monolith',[(-.328,.096),(.328,.096),(.328,1.336),(0,1.641),(-.328,1.336)],0,.501,stone,.033)
board('Deep niche',[(-.237,.666),(.237,.666),(.237,1.116),(0,1.343),(-.237,1.116)],-.256,.088,teal,.015)
for s in sides:
    beam('Roof',(0,-.19,1.619),(s*.35,-.19,1.308),.084,.285,slate)
    beam('Niche',(s*.221,-.314,.661),(s*.221,-.314,1.093),.057,.06,ivory)
for z in (.217,.469): block('Lintel',(0,-.042,z),(.728,.548,.076),ivory,.014)
digit('/32',0,-.317,.909,.169,paper)
star('Lamp',0,-.314,1.156,.073,amber)
save()
