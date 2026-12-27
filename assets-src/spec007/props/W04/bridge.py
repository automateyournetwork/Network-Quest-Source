# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from workshop import *
assert room=='W04'

prop('breakaway-span','Three numbered service bays on screw jacks. Split aqueduct, open space at the six T167 test lamps.')
for s in sides:
    x=s*1.234
    block('Foot',(x,0,.058),(.366,1.206,.116),grout,.024)
    for y in (-.264,.264):
        barrel('Screw jack',(x,y,.321),.071,.456,iron,n=9)
        for j in range(5): barrel('Thread',(x,y,.173+j*.069),.096,.029,gold,n=9)
    block('Jacking block',(x,0,.489),(.364,.796,.133),stone,.029)
    # The near surfaces slope parallel to the registered lamp array.
    p=V((s*.722,.008,1.297))
    block('Broken span',p-F*.159,(1.289,.333,1.434),grout,.046,tilt)
    for i in range(4):
        block('Aqueduct',front(p,(i-1.5)*.296,.609,-.131),(.291,.571,.194),stone,.014,tilt)
    for i in range(5):
        angle=i*.54+.48
        q=V((x-.516*s,.069,.18))+V((.406*cos(angle),0,.301*sin(angle)))
        block('Arch stone',q,(.219,.463,.216),stone,.019,(0,-angle+pi/2,0))
    beam('Buttress',(s*.194,.314,.05),(s*.193,.314,.715),.212,.331,grout)
    block('Sill',(s*.193,.311,.082),(.304,.476,.164),honey,.021)
for j,event in enumerate(('carrier','tagged','lease')):
    p=front((0,.008,1.297),z=(j-1)*.474,d=.063)
    block('Iron trough',p,(2.779,.156,.442),teal,.028,tilt)
    block('Aqueduct channel',p+F*.083,(2.716,.058,.37),ink,.028,tilt)
    for i in range(j+1):
        line('Layer mark',front(p,(i-.5*j)*.136,-.122,.139),front(p,(i-.5*j)*.136,.122,.139),.034,paper,6)
    for s in sides:
        end=front(p,s*.961,0,.141)
        line('Copper return',front(p,s*.387,0,.141),end,.019,brass,6)
        for k in range(2):
            line('Slot',front(p,s*(.827+.08*k),-.061,.14),front(p,s*(.827+.08*k),.061,.14),.018,steel,5)
    with joint('bay_'+event,p+F*.166,event,'reveal'):
        for s in sides:
            q=X*s*.595
            line('Service tick',q-X*.117,q-X*.027-U*.094,.03,aqua)
            line('Service tick',q-X*.027-U*.094,q+X*.138+U*.104,.03,aqua)
# The true cable, road repair and six lamp centres remain with the room.

prop('fiber-splice-cradle','Two ceramic troughs carry the severed loop. A sleeve fills the gap only once the cable is seated.')
block('Bed',(0,0,.082),(1.996,.847,.164),iron,.026)
block('Mat',(0,0,.171),(1.877,.734,.061),teal,.021)
for s in sides:
    x=.614*s
    for j in (-1,1):
        block('Ceramic trough',(x,j*.141,.278),(.717,.103,.213),ivory,.017,(j*-.393,0,0))
    barrel('Sheath',(x,0,.394),.129,.729,iron,X,n=10)
    for dx in (-.244,.244):
        barrel('Ferrule',(x+dx,0,.394),.167,.096,brass,X,n=10)
    barrel('Boot',(s*.246,0,.394),.104,.155,rust,X,n=10)
    sweep('Cable run',[(x,.037,.397),(s*.823,.125,.544),(s*.751,.287,.727),(s*.428,.322,.724),(s*.301,.333,.583)],.051,teal,8)
    with joint('fray_'+str(s),cue='fiber',effect='retire'):
        for k in range(4):
            a=k*tau/4
            line('Cut end',(s*.188,.048*cos(a),.394+.059*sin(a)),(s*(.091+k*.014),.085*cos(a),.394+.102*sin(a)),.015,red if k%2 else aqua,6)
    rivet((x,-.427,.085))
with joint('splice',cue='fiber',effect='reveal'):
    barrel('Sleeve',(0,0,.394),.109,.369,water,X,n=12)
    for x in (-.118,0,.118):
        barrel('Braid',(x,0,.394),.124,.039,glint,X,n=11)

prop('receiver-lantern-mast','Graduated amber sight tube beside a louvred iron tower. Separate optical scale, shutter and carrier rosette.')
barrel('Pedestal',(0,0,.116),.463,.232,iron,n=10,end=.389)
barrel('Flange',(0,0,.247),.399,.077,brass,n=10)
barrel('Tower',(0,0,.969),.263,1.387,teal,n=10,end=.209)
for z in (.371,.521,1.382,1.579,1.753):
    barrel('Gilt strap',(0,0,z),.294,.059,gold,n=10)
barrel('Lantern base',(0,0,1.829),.366,.129,brass,n=12)
barrel('Lens',(0,0,2.103),.239,.469,amber,n=12)
for s in sides:
    beam('Pillar',(s*.246,.056,1.822),(s*.246,.056,2.381),.072,.092,iron,.011)
    with joint('open_shutter_'+str(s),(s*.126,-.251,2.125),'carrier','across',s*.218):
        block('Shutter',(0,0,0),(.251,.069,.521),iron,.022)
        for j in range(5):
            block('Louvre',(0,-.044,(j-2)*.085),(.209,.023,.031),steel,.004,(-.282,0,0))
barrel('Roof',(0,0,2.442),.394,.206,teal,n=12,end=.081)
barrel('Roof lip',(0,0,2.342),.404,.042,gold,n=12)
ball('Finial',(0,0,2.585),.077,glint,9)
block('Scale',(.241,-.198,.994),(.241,.131,1.116),ink,.024)
for j in range(11):
    block('Graduation',(.239,-.276,.522+.093*j),(.164 if j%5==0 else .099,.028,.03),ivory)
with joint('optics',(.067,-.291,.589),'carrier','raise',.667):
    board('Needle',[(-.108,-.079),(.092,0),(-.108,.079)],0,.053,gold,.006)
    rivet((-.085,-.043,0),.039,red)

prop('tag-sieve','A marked pair of brass sluices. The 10 gate stays open. A toothed blade blocks 40 until the trunk edit.')
block('Sluice base',(0,0,.078),(1.41,.679,.156),iron,.018)
for s in sides:
    x=.339*s
    block('Sluice',(x,.126,.501),(.609,.209,.824),brass,.042)
    block('Channel',(x,.015,.489),(.467,.077,.747),ink,.031)
    for i in (-1,0,1):
        block('Groove',(x+.125*i,-.034,.469),(.041,.042,.656),jade,.007)
    block('Tag plate',(x,-.114,.712),(.427,.097,.264),teal,.014)
    digit('10' if s<0 else '40',x-.022 if s<0 else x,-.183,.712,.172,paper)
    beam('Canal',(x-.189,-.17,.214),(x+.189,-.17,.214),.043,.054,steel)
    for i in sides:
        block('Guide',(x+i*.231,-.111,.468),(.037,.157,.737),gold,.009)
    line('Throat',(x-.178,-.061,.326),(x+.178,-.061,.326),.04,water)
block('Beam',(0,.003,.919),(1.394,.327,.119),gold,.017)
with joint('missing_tooth',(.339,-.087,.34),'trunk','raise',.291):
    board('Tooth',[(-.149,.167),(.149,.167),(.133,-.094),(0,-.172),(-.115,-.086)],0,.071,red,.012)
    rivet((0,-.056,.072),.044,glint)
    block('Tongue',(0,0,.228),(.071,.048,.294),copper,.008)

prop('bridge-root-gauge','Forked iron yoke, closed bar and open fork. The index follows the tagged observation.')
block('Base',(0,0,.068),(1.37,.706,.136),iron,.028)
barrel('Post',(0,0,.396),.124,.615,teal,n=10)
for s in sides:
    beam('Fork',(0,0,.298),(s*.521,-.053,.828),.159,.19,iron,.021)
    beam('Upright',(s*.521,-.053,.761),(s*.521,-.053,1.084),.147,.175,brass)
    disk('Signal',(s*.52,-.088,1.052),.226,ruby if s<0 else jade,.201)
    ring('Bezel',(s*.52,-.197,1.052),.209,.029,gold,14)
block('Bar',(-.52,-.207,1.045),(.273,.047,.061),paper,.008)
for s in sides: beam('Tine',(.52,-.207,.931),(.52+s*.107,-.207,1.168),.038,.037,paper)
disk('Bearing',(0,-.062,.448),.163,brass,.271)
with joint('tree_state',(0,-.229,.449),'tagged','turn',-1.389):
    line('Indicator',(0,0,0),(-.318,0,.388),.046,gold)
    board('Indicator tip',[(-.415,.497),(-.36,.309),(-.211,.414)],0,.073,glint)
    rivet((0,-.062,0),.084,teal)


prop('herons-relay-bucket','Pivoted well scoop, stamped 40 inlet and a hinged handle on a hanging chain.')
block('Well head',(0,0,.065),(.928,.734,.13),teal,.032)
for s in sides:
    x=s*.449
    block('Jamb',(x,.064,.777),(.082,.114,1.482),oak,.011)
    barrel('Pulley bearing',(x,.061,1.481),.077,.117,brass,X,n=9)
barrel('Roller',(0,.071,1.475),.104,.878,iron,X,n=10)
disk('Chain wheel',(0,-.012,1.482),.152,brass,.121)
rivet((0,-.091,1.482),.077)
with joint('scoop',(0,-.032,.217),'helper','raise',.506):
    barrel('Scoop',(0,0,.204),.224,.403,honey,n=12,end=.336)
    for j in range(10):
        a=j*tau/10
        line('Stave edge',(.231*cos(a),.231*sin(a),.012),(.344*cos(a),.344*sin(a),.399),.012,oak,5)
    for z in (.052,.321): barrel('Band',(0,0,z),.235+.284*z,.056,brass,n=12)
    arc('Lip',(0,0,.421),.336,.018,gold,n=14)
    barrel('Hollow',(0,0,.417),.315,.018,ebony,n=12)
    arc('Handle',(0,0,.341),.359,.028,iron,0,pi,X,Z,14)
    for s in sides: rivet((s*.338,-.018,.351),.042)
    block('Stamp',(0,-.307,.264),(.326,.074,.219),teal,.012)
    digit('40',0,-.361,.262,.14,glint)
    with joint('long_chain',cue='helper',effect='retire'):
        for i in range(7):
            ring('Link',(0,0,.737+i*.073),.046,.012,steel,8)

prop('lease-request-pad','Hector’s slate, hanging tags 1, 3 and 6, the final clasp turned backwards.')
for s in sides:
    block('Easel foot',(s*.557,0,.057),(.18,.647,.114),iron,.017)
    beam('Leg',(s*.557,.286,.071),(s*.557,.019,.682),.064,.068,brass)
block('Hinged frame',(0,.062,.513),(1.507,.209,.826),oak,.039,tilt)
block('Slate',front((0,.062,.513),d=.105),(1.402,.077,.706),teal,.029,tilt)
for s in sides:
    barrel('Hinge',(s*.424,.191,.907),.068,.371,gold,X,n=10)
    rivet((s*.597,-.063,.741),.042)
sweep('Cord',[(-.594,-.109,.739),(-.384,-.188,.609),(0,-.217,.514),(.391,-.192,.577),(.604,-.109,.743)],.024,gold)
for j,label in enumerate(('1','3','6')):
    x=(j-1)*.415
    z=.514-.085*(j%2)
    with joint('option_'+label,(x,-.207,z)):
        disk('Bead',(0,0,0),.179,gold,.086,10)
        disk('Face',(0,-.054,0),.151,ivory if j!=2 else ruby,.039,10)
        digit(label,-.041 if j==0 else 0,-.083,0,.178,ink if j!=2 else paper)
        rivet((0,-.011,.167),.026,glint)
        if j==2:
            # The backwards fastener references the optional “Please” discovery.
            arc('Latch',(.083,-.073,.109),.061,.017,glint,-.23,pi*1.18,X,Z,10)
            star('Reverse hallmark',0,.061,0,.1,glint)

prop('cottage-lease-clock','Square rooftop dial. Sliding seconds ruler and a hinged chimney door under four light squares.')
block('Clock case',(-.083,.069,.561),(1.064,.482,1.104),ruby,.047)
block('Gilt foot',(-.071,.049,.058),(1.167,.61,.116),brass,.018)
p=V((-.093,-.212,.56))
disk('Dial',p,.463,ivory,.123,24)
ring('Bezel',p-Y*.073,.459,.037,gold,24)
for i in range(12):
    a=i*tau/12
    v=cos(a)*X+sin(a)*Z
    line('Notch',p+v*(.294 if i%3==0 else .341)-Y*.074,p+v*.397-Y*.074,.021,ink,5)
with joint('lease_hand',p-Y*.109,'lease','turn',1.48):
    beam('Minute hand',(0,0,-.081),(0,0,.326),.051,.061,red,.009)
    rivet((0,-.05,0),.061,iron)
block('Eave',(-.168,.061,1.076),(.97,.583,.106),slate,.019)
block('Chimney',(.483,-.01,.838),(.333,.334,.821),clay,.022)
block('Cap',(.483,-.013,1.279),(.409,.41,.123),iron,.013)
for i in sides:
    for j in sides:
        block('Byte window',(.494+i*.074,-.206,1.028+j*.088),(.098,.058,.109),paper,.009)
with joint('chimney_hatch',(.462,-.204,.661)):
    block('Hatch',(0,0,0),(.258,.061,.236),teal,.014)
    rivet((.079,-.047,0),.029)
with joint('seconds',(.488,0,.216),'lease','across',.072):
    block('Rule',(0,0,0),(.247,.223,.343),brass,.014)
    for j in range(4): block('Reading',(0,-.114,-.111+j*.073),(.144,.038,.028),glint)

prop('binding-hounds-trough','A deep enamel tray with overlapping address impressions, a wax seal and a four-toed paw print.')
block('Base',(0,0,.089),(2.193,.636,.178),iron,.024)
block('Wax',(0,0,.173),(2.016,.521,.058),honey,.011)
for s in sides:
    block('End',(s*1.041,0,.224),(.113,.632,.448),oak,.026)
    block('Flank',(0,s*.248,.289),(2.072,.093,.271 if s<0 else .48),ruby,.022)
    beam('Lip',(-1.1,s*.251,.418 if s<0 else .513),(1.1,s*.251,.418 if s<0 else .513),.044,.048,gold)
for j in range(6):
    x=(j-2.5)*.212-.166
    block('Address impression',(x,-.294,.261),(.183,.047,.177),ivory,.026)
    block('Inset',(x,-.317,.263),(.118,.016,.11),oak,.016)
for s in sides:
    x=.659*s
    ball('Pad',(x,-.294,.264),(.139,.029,.072),gold,9)
    for j in range(4):
        ball('Toe',(x+(j-1.5)*.088,-.316,.374+.048*sin(pi*j/3)),(.034,.023,.049),paper,8)
disk('Seal',(0,-.292,.286),.132,teal,.041,12)
star('Trace',0,-.323,.285,.106,glint)

prop('four-beat-hoist','A hand ratchet with four different hooks. One quarter-turn at the fresh lease.')
block('Foot',(0,0,.065),(1.011,.737,.13),iron,.031)
for s in sides:
    beam('Trestle',(s*.441,.106,.114),(s*.116,.097,1.088),.133,.147,honey,.017)
    beam('Bracket',(s*.073,-.045,.105),(s*.347,.191,.447),.072,.076,brass)
barrel('Spool',(0,.101,1.056),.285,.42,oak,Y,n=14)
with joint('ratchet',(0,-.128,1.056),'lease','turn',-pi/2):
    wheel((0,0,0),.327,brass,8,teal)
    for j in range(12):
        a=j*tau/12
        block('Tooth',(.327*cos(a),0,.327*sin(a)),(.073,.09,.054),gold,.004,(0,-a,0))
    for i in range(4):
        a=i*pi/2
        u=cos(a)*X+sin(a)*Z
        v=-sin(a)*X+cos(a)*Z
        p=.453*u
        line('Latch',u*.289,p,.027,brass)
        if i==0: arc('Hook',p,.082,.024,gold,-.843,pi*1.144,u,v,11)
        if i==1: sweep('Cleft',[p+v*.077,p+u*.068,p-v*.084,p-u*.036-v*.068],.03,paper)
        if i==2: sweep('Bent hook',[p-v*.079,p+u*.063-v*.087,p+u*.063+v*.073,p+v*.099],.022,jade)
        if i==3: arc('Eye',p,.081,.02,red,u=u,v=v,n=10)
    beam('Crank',(0,-.053,0),(.203,-.053,.16),.037,.074,glint)
    barrel('Handle',(.205,-.198,.166),.041,.22,copper,Y,n=9)

prop('three-world-loan-bench','Masonry bench with independently keyed drawers for the fibre, loom and router and one, two or three strokes.')
for s in sides:
    x=s*1.287
    block('Counter foot',(x,0,.087),(.491,1.181,.174),grout,.034)
    for j in range(4):
        block('Masonry',(x,0,.26+j*.221),(.413,1.056,.213),stone if j%2 else ivory,.018)
block('Body',(0,.027,.674),(2.963,1.301,.876),oak,.048)
for i,finish in enumerate((teal,ruby,jade)):
    x=(i-1)*.936
    with joint('loan_'+str(i+1),(x,-.624,.687)):
        block('Drawer',(0,0,0),(.871,.209,.775),finish,.042)
        for s in sides:
            for k in sides: rivet((s*.347,-.111,k*.297),.028)
        beam('Pull',(-.186,-.171,-.225),(.186,-.171,-.225),.054,.071,gold,.013)
        for j in range(i+1):
            line('Number',((j-i*.5)*.116,-.122,-.083),((j-i*.5)*.116,-.122,.234),.029,paper,7)
block('Tabletop',(0,0,1.148),(3.228,1.623,.169),stone,.043)
block('Leather mat',(0,0,1.244),(2.931,1.334,.06),ebony,.023)
for s in sides:
    beam('Brass edging',(-1.534,s*.67,1.237),(1.534,s*.67,1.237),.043,.068,gold)
for i in range(3):
    x=(i-1)*.936
    block('Test tile',(x,0,1.276),(.789,1.036,.038),ink,.017)
    if i==0:
        arc('Glass coil',(x,0,1.31),.286,.031,aqua,0,tau*.856,n=16)
        line('Fibre',(-.756,-.216,1.311),(-.653,-.416,1.313),.028,gold)
    elif i==1:
        for j in range(4):
            beam('Loom',((j-1.5)*.134,-.374,1.326),((j-1.5)*.134,.374,1.326),.057,.052,red if j%2 else gold)
    else:
        for j in range(4):
            v=V((cos(j*pi/2),sin(j*pi/2),0))
            p=V((x,0,1.316))
            line('Routing arrow',p+v*.029,p+v*.283,.031,paper)
            line('Arrow point',p+v*.22,p+v*.324,.049,glint,6,.003)

prop('neighbour-weather-arch','Two braced semaphore arms rise together on the verified tagged path. The lease has its own dial.')
for s in sides:
    x=s*.653
    block('Foot',(x,0,.089),(.362,.69,.178),grout,.033)
    block('Post',(x,0,.606),(.146,.25,1.111),teal,.024)
    for z in (.191,.789,1.067): block('Binding',(x,0,z),(.186,.275,.078),brass,.012)
    beam('Brace',(s*.207,0,1.095),(x,0,.472),.097,.131,iron,.011)
    with joint('neighbour_'+str(s),(x,-.201,1.124),'tagged','turn',-s*1.187):
        beam('Signal arm',(0,0,0),(-s*.502,0,.028),.115,.094,ivory,.017)
        block('Flag',(-s*.46,0,.023),(.232,.107,.174),red if s<0 else jade,.021)
        if s>0:
            rivet((-s*.465,-.061,.017),.049,paper)
        else:
            block('Bar',(-s*.46,-.061,.021),(.139,.013,.05),paper)
        disk('Wheel',(0,0,0),.121,brass,.134)
        rivet((0,-.092,0),.047,glint)
arc('Braced arch',(0,.066,.99),.637,.061,brass,0,pi,X,Z,18,.515)
star('Ridge',0,-.04,1.489,.107,gold)
save()
