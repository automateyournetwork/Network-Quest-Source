# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from workshop import *
assert room=='W03'

prop('last-hello-clepsydra','A stone receiver, ten engraved intervals, a dipping brass spoon and a float that drops at takeover.')
block('Footing',(0,0,.078),(.952,.687,.156),grout,.036)
barrel('Receiver',(0,0,.251),.278,.214,stone,n=12,end=.353)
arc('Lip',(0,0,.348),.332,.032,gold,n=18)
barrel('Water',(0,0,.352),.312,.023,water,n=14)
for s in sides:
    x=.382*s
    block('Column',(x,.074,.756),(.143,.267,1.26),ivory,.026)
    block('Capital',(x,.074,1.309),(.203,.317,.127),brass,.025)
    for j in range(10):
        block('Hold mark',(x,-.069,.417+.082*j),(.119 if j%5==0 else .077,.036,.029),teal)
block('Header',(0,.084,1.402),(.959,.311,.114),stone,.024)
with joint('spoon',(-.288,-.107,1.362),'active','turn',-.252,'Harriet'):
    beam('Spoon',(-.149,0,0),(.41,0,0),.056,.063,gold)
    ball('Bowl',(.461,0,0),(.184,.144,.067),brass,12)
    ball('Pool',(.465,-.005,.026),(.149,.113,.049),aqua,10)
    rivet((0,-.042,0),.052,red)
line('Throat',(.214,0,1.297),(.214,0,.364),.024,aqua)
for j in range(5):
    ball('Drip',(.217,0,.492+j*.177),(.041,.035,.061),aqua,7)
barrel('Float guide',(-.144,0,.873),.029,.997,brass,n=8)
with joint('float',(-.144,0,1.096),'active','raise',-.632,'Harriet'):
    ball('Float',(0,0,0),(.136,.107,.091),red,10)
    barrel('Band',(0,0,0),.134,.03,glint,n=10)

prop('twin-landing-throne','A wheeled double throne. Pawls and the split velvet crest point toward the active landing.')
for s in sides:
    for y in (-.487,.419):
        wheel((s*.68,y,.234597),.237,honey,7)
        block('Axle mount',(s*.68,y,.342),(.118,.186,.274),brass,.016)
    # A mechanical brake stays with each landing.
    with joint('pawl_'+str(s),(s*.629,-.619,.413),'active','turn',.651,'Harriet'):
        beam('Pawl',(0,0,0),(s*.104,0,-.203),.064,.068,gold)
        rivet((0,-.049,0),.06,red)
    block('Valance',(s*.428,-.048,.597),(.841,1.194,.312),ruby if s<0 else teal,.098)
    for i in range(3):
        block('Gilt fringe',(s*(.182+i*.198),-.65,.557),(.056,.038,.189),gold,.012)
    x=.863*s
    for y in (-.462,.357):
        barrel('Arm post',(x,y,.768),.085,.618,brass,n=10)
        barrel('Collar',(x,y,.951),.105,.07,gold,n=10)
    beam('Padded arm',(x,-.624,1.043),(x,.478,1.043),.206,.224,oak,.037)
    ball('Scroll',(x,-.596,1.036),.122,gold,10)
    beam('Stile',(x*.884,.467,.58),(x*.884,.467,1.735),.121,.176,brass)
    ball('Finial',(x*.884,.461,1.787),.116,gold,10)
    board('Upholstery',[(0,.658),(s*.718,.658),(s*.718,1.703),(s*.378,1.917),(0,2.076)],.469,.229,ruby if s<0 else teal,.06)
    beam('Coronet',(0,.396,2.096),(s*.776,.396,1.747),.079,.134,gold,.012)
    for i in range(3):
        for j in range(3):
            rivet((s*(.162+.205*i),.329,.914+.327*j),.031,brass)
block('Truck',(0,0,.423),(1.957,1.37,.13),oak,.027)
barrel('Mullion',(0,.383,1.411),.064,1.419,iron,n=8)
star('Keystone',0,.249,2.064,.133,glint)
beam('Crest slide',(-.672,.246,1.361),(.672,.246,1.361),.062,.08,brass)
with joint('active_crest',(-.363,.17,1.387),'active','across',.726,'Harriet'):
    disk('Star plate',(0,0,0),.253,iron,.113)
    ring('Bead',(0,-.059,0),.215,.031,gold,16)
    star('Active',0,-.085,0,.192,glint,8)

prop('preemption-pennon','Notched velvet streamer, catching pin, braided hoist and clasp. The crest lowers on Harriet’s turn.')
barrel('Shoe',(-.263,.038,.082),.183,.164,iron,n=10,end=.162)
barrel('Collar',(-.263,.038,.191),.134,.064,brass,n=10)
barrel('Standard',(-.263,.038,1.182),.047,2.16,oak,n=10)
ball('Acorn',(-.263,.038,2.252),(.104,.103,.119),gold,9)
for z in (.341,.544,1.243,1.844):
    barrel('Binding',(-.263,.038,z),.066,.064,brass,n=9)
with joint('hoist',(-.248,-.066,1.927),'active','raise',-.408,'Harriet'):
    board('Split flag',[(0,.091),(.577,.037),(.577,-.926),(.269,-.651),(.024,-.938)],0,.047,ruby,.013)
    for a,b in [((0,.114),(.587,.055)),((.021,-.898),(.274,-.612)),((.274,-.612),(.582,-.869))]:
        line('Gold piping',(a[0],-.035,a[1]),(b[0],-.035,b[1]),.022,gold)
    star('Henry',.299,-.044,-.298,.226,glint,7)
    barrel('Catch pin',(0,-.013,-.073),.042,.301,gold,X,n=8)
    ball('Hook',(-.116,-.016,-.01),.052,brass,8)
sweep('Braided cord',[(-.301,.127,1.963),(-.378,.127,1.526),(-.347,.127,.789)],.021,ivory)

prop('host-mapping-book','Slate leaves stay fixed when the role moves. Two gateway marks share one unbroken binding.')
for s in sides:
    x=.394*s
    block('Easel foot',(x,0,.052),(.387,.719,.104),iron,.016)
    beam('Easel',(x,.292,.087),(x,.179,.683),.074,.071,oak)
    p=V((x,-.022,.542))
    block('Cover',p,(.745,.197,.998),ebony,.033,tilt)
    block('Edge',p+.085*F,(.716,.139,.962),gold,.031,tilt)
    block('Slate',p+.153*F,(.651,.066,.9),teal,.028,tilt)
    q=p+F*.198
    for j,w in enumerate([.476,.375,.451,.234]):
        line('Chalk',front(q,-.236,-.064-j*.088),front(q,w-.236,-.064-j*.088),.018,paper,5)
    if s<0:
        for i in range(4):
            ball('Octet',front(q,-.185+i*.122,.187),.045,glint,8)
    else:
        for i in range(6):
            ball('Address',front(q,-.214+i*.085,.187),.033,aqua,7)
ring('Unbroken binding',(0,-.212,.521),.136,.034,gold,22)
for s in sides:
    rivet((s*.118,-.242,.519),.057)
    ring('Book ring',(0,-.071+s*.119,.506+.269*s),.071,.022,gold,12)

prop('source-learning-turnstile','Three black uprights and a rotating fork point to p1 or p2. The separate FDB rosette travels with the same event.')
barrel('Base',(0,0,.076),.437,.152,iron,n=12,end=.37)
for i in (-1,0,1):
    x=i*.397
    block('Upright',(x,.121,.484),(.106,.133,.843),iron,.017)
    barrel('Cap',(x,.122,.929),.093,.081,gold,n=8)
    if i:
        block('Port plate',(x,.047,1.035),(.244,.136,.322),ruby if i<0 else teal,.026)
        digit('1' if i<0 else '2',x-.046 if i<0 else x,-.046,1.049,.191,paper)
p=V((0,-.176,.556))
disk('Gate',p,.361,brass,.131)
disk('Dished wheel',p-Y*.076,.315,ink,.071)
for i in range(10):
    a=i*tau/10
    rivet(p+V((cos(a)*.276,-.118,sin(a)*.276)),.022)
with joint('port_indication',p-Y*.154,'active','turn',-1.574,'Harriet'):
    board('Arm',[(-.058,-.052),(.048,.051),(-.193,.308),(-.124,.379),(-.406,.431),(-.369,.146),(-.301,.209)],0,.065,gold,.014)
    rivet((0,-.065,0),.092,red)

prop('gratuitous-bellows','Pleated oxhide lung, fan of brass trumpets and a top handle that compresses at takeover.')
for i in range(5):
    p=V((-.113,0,.176+i*.119))
    barrel('Concertina',p,.402,.121,oak if i%2 else ruby,n=12,end=.495).scale.x=1.342
    arc('Seam',p+Z*.052,.491,.016,honey,n=14).scale.x=1.342
for z in (.082,.737):
    barrel('Beech paddle',(-.113,0,z),.524,.138,honey,n=12).scale.x=1.323
for s in sides:
    block('Rest',(s*.424,0,.048),(.101,.498,.096),iron,.014)
for i in range(-1,2):
    a=V((.258,-.096,.383+.092*i))
    b=V((.709,-.287,.411+.208*i))
    v=(b-a).normalized()
    line('Manifold',a,b,.046,brass,9,.117)
    barrel('Lip',b,.138,.038,gold,v,n=12)
    barrel('Throat',b+v*.031,.089,.019,ebony,v,n=10)
with joint('bellow_lever',(-.477,-.061,.791),'active','turn',-.194,'Harriet'):
    beam('Handle',(0,0,0),(.768,0,.219),.079,.112,teal,.016)
    barrel('Grip',(.691,0,.178),.091,.314,brass,Y,n=10)
    rivet((0,-.111,0),.064,glint)


prop('victors-roost','A hooked limestone shelf and a hinged brass claw framing the last byte 1e of VRRP group 30.')
block('Footing',(0,0,.086),(1.826,1.066,.172),grout,.034)
block('Limestone seat',(0,.073,.352),(1.963,.873,.335),stone,.041)
for s in sides:
    x=.902*s
    with joint('talon_'+str(s),(x,-.246,.349)):
        sweep('Talon',[(0,0,0),(s*.113,-.053,.053),(s*.146,-.116,-.094),(s*.058,-.144,-.197),(-s*.028,-.203,-.193)],
              [.051,.067,.052,.032,.008],gold,7)
        disk('Lock',(0,-.033,0),.094,brass,.065)
        rivet((0,-.076,0),.051,paper)
    beam('Reef hook',(.773*s,-.229,.126),(.877*s,.169,.439),.106,.168,honey,.017)
# Keep the byte together on the outboard talon, clear of Victor's caption.
block('Digit plate',(.907,-.468,.328),(.401,.113,.345),teal,.034)
sweep('Hooked claw',[(.683,-.388,.472),(.735,-.472,.488),(.771,-.534,.406),(.779,-.552,.32),(.732,-.537,.224)],
      [.041,.034,.026,.019,.006],gold,7)
digit('1',.803,-.538,.338,.201,glint)
for z in (.238,.338,.438):
    line('Hexadecimal E',(.933,-.54,z),(1.047,-.54,z),.016,glint,6)
line('Hexadecimal E',(.933,-.54,.238),(.933,-.54,.438),.016,glint,6)
for i in range(7):
    x=(i-3)*.173
    block('Feather inlay',(x,-.389,.315),(.101,.069,.242),jade if i%2 else brass,.014,(0,-.2,0))

prop('llama-wicket','Twin carved llama chutes from one arch. A striped ticket and a diamond ticket identify the two replies.')
block('Wicket foot',(0,0,.077),(2.341,.911,.154),oak,.043)
block('Sill',(0,0,.181),(2.399,.898,.068),brass,.018)
for s in sides:
    x=.746*s
    p=V((x,.079,1.227))
    barrel('Neck',(x,.123,.636),.205,.993,ivory,n=10)
    for z in (.366,.681,.763,.932):
        barrel('Woven ribbon',(x,.109,z),.217,.059,jade if s>0 else ruby,n=10)
    for j in sides:
        ball('Llama ear',p+V((.206*j,0,.284)),(.095,.098,.239),ivory,9,(0,.214*j,0))
        ball('Inset',p+V((.206*j,-.085,.284)),(.046,.047,.169),honey,8,(0,.214*j,0))
    ball('Carved llama',p,(.342,.249,.322),paper,12)
    ball('Snout',p+V((0,-.196,-.093)),(.238,.134,.147),honey,10)
    for j in sides:
        a=p+V((j*.137,-.207,.079))
        disk('Eye',a,.064,ink,.047)
        rivet(a+V((-.019,-.034,.026)),.022,paper)
        disk('Nostril',p+V((.073*j,-.322,-.056)),.031,ebony,.019,7)
    block('Ticket slot',(x,-.165,.696),(.543,.232,.224),iron,.043)
    block('Insert',(x,-.284,.686),(.403,.037,.071),ink,.011)
    block('Reply',(x,-.361,.566),(.307,.051,.351),paper,.012,(-.439,0,0))
    if s>0: block('Diamond',(x,-.409,.563),(.163,.035,.163),jade,.013,(-.439,.78,0))
    else:
        for j in sides: block('Stripe',(x+.054*j,-.409,.563),(.059,.033,.216),ruby,.011,(-.439,0,0))
    beam('Branch',(s*.273,-.091,.521),(s*.578,-.101,.703),.127,.118,brass)
    block('Jamb',(s*.273,-.087,.383),(.132,.401,.391),teal,.023)
arc('One door',(0,-.092,.554),.268,.092,teal,0,pi,X,Z,18)
arc('Door bevel',(0,-.178,.554),.27,.026,gold,0,pi,X,Z,18)
star('Gateway badge',0,-.202,.834,.093,glint)

prop('iguana-battlement','A removable stone parapet spans the bank of VLAN sockets. A spined iguana forms the handhold.')
block('Switch chassis',(0,0,.252),(2.47,.997,.504),iron,.041)
for i in range(6):
    x=(i-2.5)*.376
    block('Brass frame',(x,-.498,.252),(.311,.056,.312),brass,.016)
    block('Socket',(x,-.531,.261),(.242,.033,.19),ink,.012)
    for s in sides:
        block('Contact',(x+s*.051,-.549,.201),(.031,.024,.056),glint)
with joint('bridge_bar',(0,0,.534)):
    block('Beam',(0,0,.112),(2.524,.874,.232),grout,.038)
    block('Course',(0,0,.262),(2.582,.897,.123),stone,.014)
    for j in range(6):
        block('Stone tooth',((j-2.5)*.449,0,.392),(.305,.702,.232),ivory,.023)
    for s in sides:
        block('Tenon',(s*.937,.037,.016),(.157,.719,.194),gold,.025)
    sweep('Iguana tail',[(-1.273,.145,.478),(-1.1,.127,.607),(-.676,.107,.542),(-.269,.081,.684)],[.029,.056,.11,.144],jade,9)
    ball('Handle',(.047,.035,.695),(.698,.241,.212),moss,12)
    for j in range(6):
        r=(j-2.5)*.162
        barrel('Crest',(r,.042,.944),.109,.397-.051*abs(j-3),leaf,n=4,end=.008)
    ball('Head',(.727,-.028,.744),(.346,.242,.246),jade,11)
    disk('Eye',(.744,-.257,.814),.093,gold,.046)
    disk('Pupil',(.765,-.287,.81),.049,ink,.026)
    for x in (-.33,.406):
        sweep('Foot',[(x,-.169,.674),(x-.113,-.302,.55),(x+.038,-.339,.47)],.057,jade,7)
block('Interface plate',(0,-.46,.713),(.521,.097,.269),teal,.015)
digit('30',0,-.531,.713,.169,glint)

prop('flamingo-tag-spindle','A bent pink neck on one shaft. Two numbered tag collars rotate separately.')
barrel('Plinth',(0,0,.082),.383,.164,iron,n=12,end=.279)
barrel('Common shaft',(0,0,.814),.067,1.422,gold,n=10)
for i,label in enumerate(('10','30')):
    with joint('tag_'+label,(0,0,.483+i*.516)):
        barrel('Enamel collar',(0,0,0),.314,.289,teal if i else ruby,n=10)
        for s in sides:
            barrel('Bead',(0,0,s*.128),.348,.052,gold,n=10)
        block('Tag plate',(0,-.32,0),(.403,.069,.231),ink,.014)
        digit(label,0,-.376,0,.16,paper)
        x=.489*(-1)**i
        line('Tail pin',(0,0,0),(x,0,.076),.049,brass)
        ball('Tail',(x,0,.076),.09,red if i else jade,8)
sweep('Flamingo neck',[(0,0,1.211),(-.208,0,1.356),(-.197,0,1.606),(.041,0,1.79),(.216,0,1.749)],
      [.113,.117,.071,.081,.131],red,10)
ball('Head',(.216,0,1.756),(.174,.153,.166),rust,10)
sweep('Beak',[(.337,-.025,1.741),(.481,-.045,1.651),(.517,-.076,1.514)],[.101,.071,.023],ink,9)
rivet((.243,-.153,1.808),.043,paper)
disk('Eye',(.245,-.174,1.81),.024,ink,.024,8)

prop('rhino-port-shield','Rolled horn and a pierced iron visor protecting a single routed jack.')
block('Socket base',(0,0,.082),(1.123,.91,.164),teal,.024)
board('Shield',[(-.539,1.114),(-.576,.694),(-.445,.308),(0,.067),(.445,.308),(.576,.694),(.539,1.114),(.019,1.334)],0,.432,iron,.067)
sweep('Rim',[(-.503,-.221,1.073),(-.53,-.221,.648),(-.391,-.221,.361),(0,-.221,.16),(.391,-.221,.361),(.53,-.221,.648),(.503,-.221,1.073),(0,-.221,1.281)],.033,steel,7,True)
sweep('Rhino horn',[(0,-.184,.902),(.029,-.348,1.065),(.132,-.449,1.284),(.296,-.471,1.511)],
      [.192,.146,.086,.006],ivory,11)
block('Jack escutcheon',(0,-.223,.539),(.653,.153,.454),gold,.048)
block('Recess',(0,-.299,.54),(.537,.082,.352),ink,.02)
block('Latch key',(0,-.344,.695),(.173,.019,.089),iron)
for j in range(6):
    block('Contact',((j-2.5)*.069,-.341,.43),(.031,.031,.079),copper)
for s in sides:
    disk('Aperture bolt',(s*.364,-.247,.858),.056,glint,.054,6)
    beam('Brace',(s*.426,.017,.674),(s*.492,.368,.128),.113,.091,brass)


prop('island-ferry-puzzle','Two disjoint water basins with separate moorings. A rocking jetty sits between them.')
# The shore sits downstage of Rudy’s caption.
block('Keel',(0,-.068,.033),(1.187,.799,.066),oak,.021)
for s in sides:
    x=.298*s
    barrel('Basin',(x,-.177,.105),.205,.09,brass,n=12,end=.279)
    barrel('Water',(x,-.177,.148),.253,.021,water,n=12)
    arc('Rim',(x,-.177,.159),.261,.018,gold,n=14)
    ball('Island',(x,-.183,.16),(.139,.113,.038),leaf,9)
    barrel('Cleat',(x,-.278,.206),.044,.111,iron,n=8)
    barrel('Mooring',(x,-.278,.261),.068,.029,ruby if s<0 else teal,n=8)
    rivet((x,-.338,.224),.029)
with joint('floating_wharf',(0,-.348,.192)):
    block('Plank',(-.118,0,0),(.44,.13,.044),honey,.012,(0,.082,0))
    for j in range(4): block('Tread',(-.069*j,-.015,.03+j*.005),(.047,.141,.018),ivory)
    rivet((0,-.083,0),.041,red)

prop('exchange-loan-cart','Two hinged hatches with a host glyph and a three-port switch. A folding table opens toward the visitor.')
for s in sides:
    x=s*.864
    for y in (-.409,.411):
        wheel((x,y,.237567),.24,copper,7)
        block('Strut',(x,y,.367),(.102,.083,.339),teal,.014)
    block('Drawer',(s*.567,.049,.64),(1.073,.886,.438),teal if s>0 else ruby,.037)
    for j in range(5):
        block('Reeding',(s*(.129+j*.216),-.392,.637),(.052,.058,.294),brass,.01)
    disk('Pull',(s*.571,-.443,.632),.122,gold,.067)
    rivet((s*.572,-.493,.632),.061,ink)
    p=V((s*.555,.247,1.017))
    block('Hatch',p,(1.038,.149,.515),oak,.031,tilt)
    block('Illustrated panel',p+F*.076,(.934,.063,.447),ivory,.021,tilt)
    if s<0:
        q=p+F*.122
        block('Host',q,(.436,.052,.271),ruby,.017,tilt)
        block('Screen',q+F*.029,(.349,.016,.184),ink,.011,tilt)
        beam('Pedestal',front(q,-.172,-.15),front(q,.174,-.15),.037,.083,brass)
    else:
        block('Bridge',p+F*.129,(.689,.058,.232),teal,.019,tilt)
        for j in (-1,0,1): block('Port',front(p,j*.193,0,.161),(.117,.028,.087),glint,.006,tilt)
    for j in sides: barrel('Hinge',(s*.538+.307*j,.297,.791),.064,.139,brass,X,n=10)
    beam('Drop leaf support',(s*.91,.049,.496),(s*.91,-.604,.791),.064,.072,gold)
    block('Carry handle',(s*1.194,.079,.786),(.163,.75,.109),brass,.024)
block('Frame',(0,.03,.434),(2.274,1.023,.116),iron,.031)
with joint('folding_desk',(0,-.184,.812)):
    block('Fold-down oak',(0,-.131,0),(2.314,.67,.084),honey,.02)
    for s in sides:
        q=V((s*.54,-.139,.052))
        block('Loan slip',q,(.767,.454,.022),paper,.012)
        for i in range(3):
            block('Witness',q+V((-.021,.123-i*.107,.018)),(.573,.039,.014),jade if s>0 else ruby)
    beam('Gold rail',(-1.143,-.464,.023),(1.143,-.464,.023),.037,.044,gold)
save()
