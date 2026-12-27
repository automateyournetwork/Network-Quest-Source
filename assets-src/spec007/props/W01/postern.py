# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from workshop import *
assert room=='W01'

prop('postern-saddle-counter','Split leather slopes, brass in/out arrows, tortoise scutes and an iron spine.')
for side in sides:
    for y in (-.63,.63):
        p=V((1.43*side,y,0))
        barrel('Turned foot',p+Z*.055,.165,.11,iron,n=8)
        barrel('Reeded leg',p+Z*.52,.137,.89,oak,n=8,end=.099)
        for z,r in ((.19,.158),(.27,.143),(.81,.159),(.91,.168)):
            barrel('Brass ferrule',p+Z*z,r,.049,brass,n=10)
        beam('Knee brace',p+Z*.43,p+Z*.88-X*side*.55,.13,.105,honey,.012)
    beam('Boot stretcher',(side*1.43,-.72,.29),(side*1.43,.72,.29),.1,.09,gold)
    block('Book rail',(side*1.726,0,.95),(.15,1.66,.25),oak,.023)
    block('Gate rim',(side*1.72,0,1.205),(.234,1.69,.25),brass,.038)
    block('Opener shoe',(side*1.522,0,1.279),(.482,.81,.102),iron,.02)
    block('Bent oak',(side*.746,0,1.129),(1.40,1.705,.153),honey,.034,(0,.15*side,0))
    block('Writing leather',(side*.68,-.05,1.224),(1.15,1.47,.032),ruby if side<0 else teal,.014,(0,.15*side,0))
    for y in (-.786,.684):
        beam('Gilt crease',(side*.123,y,1.3),(side*1.25,y,1.131),.032,.032,gold,.005)
    for i in range(4):
        x=side*(.264+.292*i)
        block('Inlaid apron',(x,-.759,.719),(.316,.165,.352),oak if i%2 else ebony,.017)
        disk('Tortoise shield',(x,-.859,.722),.153,brass,.026,6)
        disk('Shell',(x,-.884,.722),.122,jade if i%2 else honey,.022,6)
        rivet((x,-.901,.722),.022)
    # Arrow descends on reception, rises on departure.
    x=1.375*side
    block('Arrow plate',(x,-.806,.708),(.364,.147,.531),teal if side>0 else ruby,.036)
    board('Direction',[(x+u,.708+v*side) for u,v in [(-.048,-.158),(.048,-.158),(.048,.023),(.127,.023),(0,.18),(-.127,.023),(-.048,.023)]],-.901,.05,glint)
    for x in (.27,.85,1.64): rivet((side*x,-.907,.965))
block('Mortise',(0,0,.958),(3.60,1.73,.207),oak,.041)
block('Front binding',(0,-.883,1.019),(3.61,.068,.048),gold,.01)
block('Central spine',(0,0,1.188),(.164,1.824,.284),iron,.024)
for s in sides: block('Iron rim',(s*.051,0,1.305),(.025,1.821,.04),steel,.008)
disk('Lock',(0,-.862,.736),.219,iron,.112,10)
ring('Lock rim',(0,-.929,.736),.175,.017,gold,12)
star('Seal',0,-.929,.736,.132,glint)

prop('lantern-letter-opener','Honed crescent, wick, amber hood and a pin that swings clear when Gary opens the wrapper.')
barrel('Counterweight',(0,0,.048),.281,.096,iron,n=12,end=.221)
barrel('Foot moulding',(0,0,.119),.226,.049,brass)
line('Curved handle',(-.111,.114,.139),(-.209,.114,.964),.056,oak,8)
sweep('Bow',[(-.136,.121,.181),(-.241,.121,.63),(-.207,.121,.903),(-.012,.121,1.04)],.041,gold)
with joint('peel',(-.087,-.049,.406),'opened','turn',-.216):
    board('Crescent',[(-.06,-.232),(.144,-.193),(.275,-.068),(.299,.144),(.228,.31),(.285,.433),(.115,.334),(.103,.163),(.142,.039),(-.045,-.024)],0,.107,steel,.017)
    sweep('Honed edge',[(x,-.051,z) for x,z in [(-.059,-.22),(.14,-.179),(.264,-.053),(.28,.115),(.213,.303)]],.015,paper)
    disk('Tang',(0,-.018,-.06),.104,iron,.142)
    rivet((0,-.103,-.06),.061)
ball('Amber hood',(0,.029,.968),(.194,.17,.171),amber)
barrel('Brim',(0,.027,1.045),.314,.067,brass,n=12)
barrel('Tin shade',(0,.027,1.142),.286,.161,teal,n=12,end=.081)
barrel('Chimney',(0,.027,1.235),.089,.089,gold,n=10)
for s in sides: line('Guard',(s*.17,-.055,.849),(s*.21,-.055,1.027),.015,gold)

prop('ridge-sighting-vane','Forked needle, negative-space roofs, striped post and gilt bearing ring.')
barrel('Bearing',(0,0,.08),.334,.16,iron,n=10,end=.267)
barrel('Collar',(0,0,.201),.247,.082,gold)
barrel('Pole',(0,0,.631),.054,.88,teal)
for z in (.314,.465,.616): barrel('Stripe',(0,0,z),.061,.042,glint)
for s in sides:
    sweep('Sight brace',[(0,0,.492),(s*.238,0,.632),(s*.312,0,.883)],.042,brass)
    line('Prong',(s*.594,0,1.03),(s*.694,0,1.272),.045,iron,7,.023)
    ball('Bearing bead',(s*.695,0,1.275),.029,glint,8)
roof=[(-.49,.898),(-.49,1.036),(-.352,1.163),(-.187,1.011),(-.187,1.114),(-.064,1.114),(-.064,1.217),(.083,1.35),(.229,1.217),(.229,1.04),(.337,1.138),(.481,1.019),(.481,.898)]
sweep('Cut village',[(x,0,z) for x,z in roof],.045,iron)
sweep('Roof bevel',[(x,-.041,z) for x,z in roof],.013,glint)
beam('Crosshair',(-.651,0,.882),(.647,0,.882),.092,.093,iron)
board('Sighting arrow',[(-.696,.882),(-.448,.736),(-.448,1.028)],-.071,.119,gold)
disk('Compass',(0,-.092,.851),.143,red,.079)
star('Bearing',0,-.15,.851,.135,paper)

prop('padding-comb','Sixteen individually pinned bone teeth in four sets, sixteen tiny zeroes and a red wax stop.')
block('Slide bed',(0,0,.109),(1.563,.692,.218),teal,.049)
block('Felt channel',(0,0,.237),(1.51,.513,.079),ink,.014)
for s in sides: block('Keeper',(0,s*.254,.246),(1.488,.068,.096),brass,.011)
block('Packet stop',(-.737,-.095,.504),(.094,.447,.603),red,.021)
disk('Wax stop',(-.715,-.333,.563),.083,ruby,.061,9)
star('Stamp',-.715,-.377,.563,.059,glint)
for k in range(16):
    x=-.626+(k//4)*.348+(k%4)*.079
    with joint('padding_'+str(k+1),(x,-.104,.27),'opened','raise',.128):
        block('Sliding ivory tooth',(0,0,.187),(.056,.158,.444),paper,.011)
        barrel('Polished tip',(0,0,.417),.03,.052,ivory,n=8,end=.013)
        rivet((0,-.087,.298),.021,brass)
    arc('Tiny zero',(x,-.36,.111),.022,.0095,glint,u=X,v=Z,n=10,h=.05)
for x in (-.286,.063,.413):
    block('Finger space',(x,-.129,.316),(.026,.223,.207),copper,.005)

prop('header-loupe','Four faceted square lenses on an octagonal eyepiece with one numeral 5, index, pin and threaded barrel.')
barrel('Stand',(0,0,.068),.27,.136,brass,n=10,end=.193)
barrel('Post',(0,.105,.363),.064,.489,iron)
for z in (.146,.211,.276): barrel('Thread',(0,.105,z),.082,.038,gold)
disk('Sleeve',(0,.123,.677),.272,teal,.229)
with joint('loupe',(0,-.049,.684)):
    disk('Eyepiece',(0,0,0),.366,iron,.18,8)
    for a in sides:
        for b in sides:
            x,z=a*.15,b*.15
            block('Bezel',(x,-.108,z),(.294,.109,.294),gold,.032)
            block('Ground glass',(x,-.155,z),(.242,.074,.242),jade,.04)
            if a==b==1:
                digit('5',x,-.198,z,.154,paper)
            else:
                block('Reflection',(x-.028,-.192,z+.013),(.135,.019,.036),aqua,.007,(0,-.738,0))
                rivet((x+.054,-.192,z+.055),.02,paper)
    disk('Pivot',(0,-.167,0),.047,red,.079,8)
    board('Sight',[(-.071,.34),(.071,.34),(0,.454)],-.117,.072,red)
for s in sides:
    line('Adjuster',(s*.221,.141,.65),(s*.328,.141,.65),.085,brass)
    barrel('Knurl',(s*.331,.141,.65),.096,.075,gold,X,n=12)


prop('cache-wax-warmer','Open wick beneath dished wax wells. The neighbour seal rises only on local resolution.')
for s in sides:
    beam('Trestle',(s*.419,.103,.066),(s*.335,.091,.65),.081,.087,iron)
    block('Paw foot',(s*.419,.102,.054),(.156,.482,.108),brass,.031)
    sweep('Handle',[(s*.401,0,.587),(s*.505,0,.756),(s*.402,0,.762)],.031,gold)
    x=.223*s
    barrel('Brass bowl',(x,0,.704),.112,.149,brass,n=14,end=.204)
    arc('Rolled rim',(x,0,.765),.198,.017,gold,n=18)
    barrel('Wax',(x,0,.778),.172,.015,red if s<0 else slate)
    if s>0:
        with joint('cache_stamp',(x,0,.788),'phase','raise',.109,'resolved'):
            barrel('Impression',(0,0,0),.121,.041,teal,n=8)
            disk('Handle',(0,-.041,.014),.061,glint,.086,8)
block('Hob',(0,0,.59),(.893,.492,.097),iron,.028)
barrel('Burner',(0,0,.082),.238,.164,copper,n=12,end=.182)
barrel('Wick',(0,0,.209),.062,.093,coal)
sweep('Flame',[(0,0,.232),(-.043,0,.331),(.014,0,.407),(-.023,0,.511)],[.044,.104,.057,.006],amber,8)
ball('Core',(-.026,-.079,.324),(.043,.054,.078),fire,8)

prop('far-link-horn','Flared copper bell facing out of the gate. Gold bands, pierced tuning key and looped brass pipe.')
block('Socket',(0,0,.057),(.714,.621,.114),iron,.042)
barrel('Gimbal',(0,0,.182),.255,.156,brass,n=10,end=.099)
barrel('Socket stem',(0,0,.367),.081,.298,teal)
arc('Tuning loop',(-.095,0,.568),.246,.059,copper,.702,pi*2.39,X,Z,24)
sweep('Mouthpiece',[(-.323,0,.488),(-.435,-.091,.692),(-.489,-.22,.753)],.059,brass)
ball('Lip',(-.476,-.225,.754),(.089,.061,.091),gold,8)
axis=V((.561,-.791,.38)).normalized()
p=V((.252,-.149,.919))
line('Bell throat',p-axis*.518,p-axis*.186,.068,copper,16,.205)
line('Flared bell',p-axis*.2,p,.194,copper,16,.354)
barrel('Bell rim',p,.358,.042,gold,axis,20)
for offset,r,m in [(.024,.314,brass),(.03,.263,oak),(.039,.17,ebony),(.046,.102,ink)]:
    barrel('Trumpet bore',p+offset*axis,r,.009,m,axis,18)
for k in range(3): barrel('Band',p-axis*(.421-.056*k),.114+.016*k,.022,gold,axis,14)
ring('Tuning key',(-.191,-.081,.831),.104,.023,glint,14)

prop('ttl-snuffer-wheel','Gilt index on one notched ratchet and a tin snuffer. The send turns it one tooth.')
block('Plinth',(0,0,.059),(1.362,.577,.118),teal,.038)
p=V((-.198,0,.591))
disk('Drive plate',p,.437,ink,.208,24)
ring('Gilt rule',p-Y*.103,.408,.026,gold,24)
for i in range(16):
    a=i*tau/16
    v=V((cos(a),0,sin(a)))
    line('Notch',p+.424*v,p+.509*v,.039,brass,6,.052)
    line('Index',p-Y*.132+.298*v,p-Y*.132+.378*v,.017,ivory)
with joint('hop',p-Y*.146,'sent','turn',-tau/16):
    wheel((0,0,0),.305,copper,8,gold)
    board('Arrow',[(-.049,.172),(.049,.172),(0,.399)],-.061,.019,red)
    rivet((0,-.102,0),.069,glint)
barrel('Candlestick',(.493,0,.208),.169,.171,brass,end=.096)
barrel('Tallow',(.493,0,.441),.101,.334,ivory,n=10)
ball('Flame',(.493,0,.654),(.052,.063,.106),amber,8)
with joint('snuff',(.493,0,.951),'sent','raise',-.143):
    beam('Travelling arm',(0,.107,0),(-.351,.123,-.078),.044,.06,gold)
    barrel('Tin hood',(0,0,0),.174,.214,steel,n=12,end=.071)
    barrel('Rim',(0,0,-.084),.178,.035,gold)
    rivet((0,-.11,.012),.035)
    ball('Knob',(0,0,.137),.048,brass,8)

prop('proxy-puppet-stage','Offset proscenium, pleated curtains, ingress silhouette, counterweighted pull and two separate hand puppets.')
block('Footlights',(0,0,.099),(2.418,1.447,.198),oak,.049)
block('Stage apron',(0,-.541,.225),(2.39,.341,.103),honey,.026)
for i in range(-4,5):
    ball('Footlight',(i*.249,-.662,.252),(.043,.063,.071),amber,8)
board('Backdrop',[(-1.089,.196),(1.099,.196),(1.099,1.673),(.721,2.087),(.032,2.291),(-.719,2.091),(-1.089,1.62)],.369,.157,teal,.031)
for s in sides:
    for j in range(3):
        x=s*(.806+.146*j)
        sweep('Gathered velvet',[(x,-.231,1.632),(x+s*.037,-.269,1.163),(x+s*.09,-.311,.892),(x,-.29,.257)],[.138,.123,.076,.138],red if j%2 else ruby,9)
        barrel('Tie',(x+.088*s,-.301,.907),.092,.097,gold,n=8)
    x=s*.388-.04
    block('Pawn body',(x,-.147,.569),(.469,.192,.565),jade if s>0 else ruby,.069)
    ball('Puppet',(x,-.163,1.009),(.227,.198,.239),ivory)
    ball('Nose',(x-.193*s,-.238,1.017),(.097,.089,.063),honey,8)
    disk('Eye',(x-.059*s,-.35,1.061),.039,ink,.028,8)
    barrel('Cap',(x,-.162,1.21),.247,.153,red if s<0 else gold,n=12,end=.084)
    beam('Puppet arm',(x,-.141,.839),(x+.182*s,-.274,.718),.066,.079,ivory)
    line('String',(x,-.184,1.29),(x,-.184,1.99),.012,glint)
# The scenery is a rehearsal, independent of any route answer.
with joint('mechanical_shadow',(.027,.23,1.273)):
    board('Gate shadow',[(-.326,-.162),(.331,-.162),(.218,.039),(.093,.103),(.031,.19),(-.102,.142),(-.223,.021)],0,.045,ink)
    disk('Shadow eye',(-.094,-.042,.06),.029,glint)
    disk('Carved shell',(.113,-.037,-.038),.111,teal,.034,6)
    disk('Head',(-.151,-.031,.031),.099,ink,.02,12)
    block('Slider',(0,-.015,-.182),(1.23,.061,.047),brass)
arc('Arch',(-.11,-.197,1.493),1.024,.145,oak,0,pi,X,Z,22,.637)
arc('Gilding',(-.11,-.312,1.493),1.024,.041,gold,0,pi,X,Z,22,.637)
disk('Top rose',(-.11,-.28,2.17),.237,gold,.167)
disk('Crest',(-.11,-.372,2.17),.201,ruby,.053)
star('Morning star',-.11,-.41,2.17,.178,glint)
line('Pulley',(1.143,.12,.602),(1.143,.12,1.752),.023,gold)
ball('Weight',(1.143,.12,.621),(.079,.071,.139),brass,8)

prop('archive-diptych','Hinged unequal leaves. An empty archive recess, vellum field page and sliding date bead.')
for s in sides:
    x=s*.706
    block('Corner foot',(x,0,.063),(.267,.715,.126),iron,.027)
    beam('Kickstand',(x,.285,.079),(x,.015,.697),.077,.087,brass)
for x,w,m in [(-.536,.711,ink),(.379,1.012,paper)]:
    block('Case',(x,0,.669),(w,.207,1.017),iron,.042)
    block('Inset',(x,-.119,.68),(w-.092,.05,.887),gold,.022)
    block('Window',(x,-.148,.68),(w-.159,.05,.808),m,.018)
    for z in (.306,1.071):
        for s in sides: rivet((x+s*(w/2-.065),-.171,z),.027)
barrel('Hinge',(-.151,-.083,.633),.065,1.139,brass,n=10)
for z in (.143,.476,.917,1.156): barrel('Knuckle',(-.151,-.086,z),.08,.079,gold,n=10)
for z,w in [(.902,.53),(.782,.591),(.669,.324)]:
    block('Ruled sample',(.069+w/2,-.181,z),(w,.026,.033),teal,.007)
beam('Date rail',(.021,-.185,.436),(.75,-.185,.436),.042,.043,brass)
with joint('receipt',(.137,-.231,.445),'sent','across',.479):
    disk('Date bead',(0,0,0),.109,red,.049,10)
    star('Issued mark',0,-.044,0,.073,paper)

prop('envelope-shuttle','Feathered courier riding on grooved pulleys. Chevron jaw lifts as the new envelope is sent.')
for s in sides:
    for j in range(3):
        board('Brass feather',[(s*x,z-.104*j) for x,z in [(.226,.71),(.521,.742),(.89,1.026),(1.053,1.083),(.982,.856),(.683,.667),(.278,.561)]],.115-j*.071,.067,gold if j!=1 else copper,.016)
        beam('Wing shaft',(s*.289,.023-j*.071,.651-.104*j),(s*.947,.023-j*.071,.965-.104*j),.024,.027,glint,.004)
    disk('Runner',(s*.312,0,.574),.146,iron,.137)
    ring('Groove',(s*.312,-.075,.574),.125,.024,gold,16)
    rivet((s*.312,-.106,.574))
block('Courier case',(0,-.073,.475),(.743,.266,.325),teal,.047)
with joint('jaw',(0,-.235,0),'sent','raise',.114):
    board('Removable jaw',[(-.381,.006),(.381,.006),(.381,.347),(0,.208),(-.381,.347)],0,.067,brass,.012)
    for s in sides: beam('Fold',(s*.38,-.06,.349),(0,-.06,.185),.049,.03,gold)
    disk('Seal',(0,-.083,.191),.078,red,.045)
block('Wire shoe',(0,.031,.047),(.29,.17,.094),iron,.014)
for s in sides: beam('Jaw guide',(s*.107,.037,.07),(s*.24,.033,.40),.049,.057,brass)

prop('gateway-crook','Rope bound staff, hinged gilt loop, road fork and heel ferrule.')
barrel('Shoe',(-.064,0,.068),.21,.136,iron,n=8,end=.126)
barrel('Crook',(-.067,0,.622),.064,1.054,oak,n=9,end=.041)
for z in (.165,.341,.409,.477,.545,.613,1.108):
    barrel('Binding',(-.068,0,z),.072,.036,gold if z in (.165,1.108) else ivory,n=8)
arc('Hook',(.051,0,1.279),.235,.054,brass,-.693,pi*1.181,X,Z,16,.271)
line('Heel',(-.064,0,.775),(-.147,0,1.149),.057,honey)
with joint('local_loop',(.056,-.023,1.284)):
    arc('Latch',(0,0,0),.206,.029,glint,3.529,5.693,X,Z,12)
    disk('Hinge',(-.193,-.072,-.084),.064,red)
board('Road spur',[(-.309,.818),(.101,.818),(.101,.735),(.326,.898),(.101,1.072),(.101,.986),(-.309,.986)],-.119,.104,teal,.017)
line('Waymark',(-.227,-.179,.902),(.151,-.179,.902),.021,paper)
save()
