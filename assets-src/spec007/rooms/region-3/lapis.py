# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""W12. A double crown, carved terraces and the returning Iron City tray.
Original artwork CC BY 4.0. No private files or third-party fonts.
"""
from carving import *

lapis=col('Polished lapis','193a66',.26)
glaze=col('Blue faience','106992',.24)
ochre=col('Burnt umber','8b3925')
sand=col('White sand','ffe3a2')
blue=col('Canal blue','168ea7',.13)
sun=col('Hot iron','ffc04b',.02,1.33)

def pyramid(x,py,y,r,h):
    p=at(x,py,y)
    for s in sides:
        mesh('Dune pyramid',[p,p+V((s*r,0,-h)),p+V((-.18*r,-r,-h))],[(0,1,2)],wood if s<0 else terra)
        mesh('Solar capstone',[p,p+V((s*r,0,-h))*.14,p+V((-.18*r,-r,-h))*.14],[(0,1,2)],gleam)
    for j in range(5):
        s=(j+4)*.093
        line('Cut course',p+V((-r,0,-h))*s,p+V((-.18*r,-r,-h))*s,.017,ochre,5)

def dunes():
    frame('dunes')
    sky=col('Rose horizon','dc7741',.04,.49)
    block('Desert sky',(0,19,-1),(42,1,24),sky)
    for i,m in enumerate([apricot,glow,gleam]):
        barrel('Solar halo',at(-6.94,58,17.46-i*.061),1.631-i*.237,.046,m,F,41)
    for j in range(17):
        p=at(ran(-15,15),ran(-64,125),16.731)
        ball('High cloud',p,(ran(.59,2.751),.049,ran(.032,.12)),pick([pollen,sand,peach]),6)
    for q in [(-3.756,27,14.19,2.759,3.423),(-7.623,94,13.88,2.11,2.62),
              (3.916,67,14.7,2.84,3.44),(7.04,16,13.74,3.39,4.477),
              (-12,26,14.81,3.22,4.118),(12,56,14.53,3.45,4.434)]:
        pyramid(*q)
    for i in range(24):
        p=at(ran(-15,15),ran(189,257),ran(10.66,12.62))
        ball('Drift',p,(ran(2.47,5.21),1.51,ran(.733,1.521)),pick(dune),9,(0,ran(-.27,.27),0))
    for s in sides:
        for j in range(3):
            p=at(s*(9.058+j*1.787),246,7.267+j*.47)
            sweep('Bent date palm',[p,p+X*.267*s+Z*1.493,p+X*.414*s+Z*2.285,p+X*.193*s+Z*3.31],
                  [.201,.154,.16,.247],bark,8)
            q=p+X*.193*s+Z*3.31
            for i in range(8):
                a=i*tau/8
                v=X*cos(a)+Y*sin(a)
                pts=[q,q+v*.65+Z*.423,q+v*1.376+Z*.377,q+v*1.795-Z*.175]
                sweep('Frond',pts,[.103,.12,.087,.018],fern)
                for k in range(7):
                    u=k*2.94/7
                    start=pts[int(u)].lerp(pts[int(u)+1],u%1)
                    blade(start,v*.118-U*.416,.123,pick([pine,fern,moss,bud]))
            for i in range(5):
                ball('Date',q+X*ran(-.238,.238)-Z*ran(.069,.469),(.103,.082,.177),pick([cedar,terra,wood]),7)

def obelisk(p,k):
    p=V(p)
    for j in range(6):
        w=.839-.056*j
        block('Obelisk course',p+Z*(j+.5)*.576*k,(w*k,w*k,.59*k),dune[(j+2)%6],.032)
        for s in sides:
            block('Lapis border',p+Z*(j+.5)*.576*k-Y*w*.5*k+X*s*w*.339*k,
                  (.052*k,.051*k,.567*k),lapis)
        q=p+Z*(j+.5)*.576*k-Y*w*.52*k
        barrel('Sun glyph',q,.116*k,.043,jade,-Y,n=[3,6,4,8,4,3][j])
        block('Divider',q+Z*.228*k,(.367*k,.03,.036*k),ochre)
    barrel('Pyramidion',p+Z*3.724*k,.427*k,.55*k,gold,n=4,end=.001).rotation_euler.z=.785

def temples_wall():
    frame('temple_court')
    for s in sides:
        for j in range(5):
            obelisk((s*(10.261+1.741*j),1.667+sin(j)*.926,0),1.59-.271*(j%3))
        for i in range(6):
            p=V((s*(9.757+i*1.227),-1.16,0))
            for j in range(4):ball('Desert rubble',p+X*ran(-.57,.57),(ran(.319,.854),.713,ran(.32,.726)),pick(dune),7)
            for j in range(3):tuft(p-Y*1.941+X*ran(-.743,.678),ran(.913,1.36),[fern,moss,pine,pollen])
        # Papyrus-column avenue framing the descending central stair.
        for x,y,h in [(2.664,5.8,4.523),(6.354,7.31,3.101),(9.08,6.4,3.4)]:
            p=V((s*x,y,0))
            for i in range(4):
                barrel('Drum',p+Z*(i+.5)*h/4,.444,h/4-.012,pick(dune),n=13)
            for i in range(9):
                a=tau*i/9
                v=X*sin(a)+Y*cos(a)
                line('Reed',p+v*.435+Z*.091,p+v*.435+Z*(h-.358),.043,dune[5],6)
                blade(p+v*.441+Z*(h-.858),v*.247+Z*.591,.182,jade if i%2 else lapis)
            for z,r,d,m in [(.281,.55,.546,ochre),(.587,.529,.098,gold),(h-.347,.582,.184,glaze),
                            (h-.221,.614,.099,gold),(h-.095,.703,.166,ochre)]:
                barrel('Ringed capital',p+Z*z,r,d,m,n=12)
    for j in range(7):
        block('Broad descending tread',(0,7.97-j*.479,.853-j*.115),(5.032,.672,.343),dune[2 if j%2 else 4],.056)
        block('Blue nosing',(0,7.693-j*.479,1.009-j*.115),(5.077,.09,.064),lapis,.017)
    block('Lintel',(0,5.794,4.593),(6.845,1.205,.59),ochre,.095)
    for z,w,m in [(4.313,6.835,gold),(4.488,7.043,lapis),(4.842,7.25,dune[5])]:
        block('Portal course',(0,5.71,z),(w,1.226,.146),m,.037)
    for i in range(-16,17):
        block('Crenellated trim',(i*.20,5.042,4.696),(.119,.084,.196),jade if i%2 else gold)
    for s in sides:
        block('Column dais',(s*4.669,3.49,.147),(3.369,2.18,.294),dune[3],.061)
        for j in range(3):
            block('Side step',(s*4.669,2.519+j*.281,.109+j*.134),(3.369,.49,.208),dune[4-j],.033)
        for i in range(7):
            block('Stone course',(s*(3.629+i*.943),6.997,.705),(.918,1.47,1.367),pick(dune),.045)
    floor('temple')
    frame('incised_channels')
    for s in sides:
        for j in range(4):
            block('Sun channel',(s*(.288+j*1.341),-1.541,.011),(.128,2.095,.024),lapis)
            for i in range(4):
                block('Dental cut',(s*(.459+j*1.341),-.722-i*.467,.015),(.276,.105,.031),gold)
        for j in range(5):
            p=V((s*(6.335+j*.779),-1.339,.026))
            arc('Paving stamp',p,.341,.028,glaze,n=7)
            block('Stone diamond',p,(.274,.274,.026),ochre,0,(0,0,.785))

def ibis():
    fit('isidora-the-ibis',True)
    for s in sides:
        sweep('Reed leg',[(s*.246+.283,0,.031),(s*.246,0,.047),(s*.246-.109,0,.54),(.229*s,0,1.242)],.053,ochre)
        for j in range(-1,2):
            line('Toe',(s*.246,0,.041),(.239+s*.246,-.086+j*.164,.037),.037,wood)
    ball('Saffron ibis',(-.127,0,1.183),(.863,.415,.539),apricot,14)
    sweep('Long neck',[(.21,0,1.149),(.486,0,1.633),(.298,0,2.201),(.455,0,2.655)],
          [.401,.281,.198,.292],gold,10)
    for j in range(3):
        for i in range(5):
            p=V((.23-.198*i,-.296-.107*j,1.517-j*.142))
            v=V((-.669+.059*j,-.026,-.416-.053*j))
            blade(p,v,.213,[lapis,glaze,blue][j],True)
    ball('Ibis head',(.394,-.017,2.594),(.456,.39,.404),gold,12)
    sweep('Curved bill',[(.621,-.173,2.547),(1.082,-.241,2.48),(1.341,-.232,2.149),(1.401,-.203,1.751)],
          [.196,.143,.079,.013],night,9)
    eyes((.401,-.363,2.721),.164,.143,.035)
    for i in range(4):
        blade((.181,-.137,2.796),V((-.494-.061*i,0,.04+.086*i)),.104,lapis if i%2 else blue)
    arc('Collar',(.397,0,1.853),.254,.081,lapis,n=17)
    seal((.399,-.236,1.769),.143)
    frame('reed_letter',at(-3.728,217,2.633),cue='released',value='true',effect='retire')
    p=card(ZERO,.833,.467,cream)
    for s in sides:line('Fold',p,p+U*.18+X*s*.37,.021,brass)
    barrel('Seal',p+F*.045,.091,.066,wine,F,8)

def sphinx():
    fit('the-double-crowned-sphinx',True)
    ball('Haunches',(0,.095,.791),(1.064,.869,.747),dune[1],15)
    for s in sides:
        x=.783*s
        barrel('Folded leg',(x,-.281,.593),.368,1.036,dune[5],n=11)
        ball('Paw',(x,-.642,.244),(.529,.416,.271),dune[5],10)
        for j in range(-1,2):ball('Toe',(x+j*.224,-.954,.223),(.126,.161,.153),sand,9)
        for i in range(6):
            q=V(((1.075-.032*i)*s,-.281,.63+i*.263))
            block('Striped mantle',q,(.687,.585,.306),glaze if i%2 else lapis,.057,(0,.084*s,0))
            block('Gold inlay',q-Y*.294+Z*.098,(.69,.031,.049),gold)
    for i in range(3):
        arc('Necklace',(0,-.717,1.321),.577+i*.121,.078,gold if i%2==0 else jade,
            pi,2*pi,u=X,v=U,n=18,h=.41+i*.099)
    seal((0,-.855,.736),.233,lapis)
    ball('Stone lion',(0,-.252,1.798),(.959,.678,.793),dune[5],17)
    for s in sides:
        blade((s*.69,-.432,2.028),V((s*.341,0,.606)),.294,wood)
        ball('Whisker pad',(.213*s,-.846,1.628),(.301,.242,.244),sand,11)
        for j in range(3):
            line('Whisker',(.242*s,-1.004,1.61+j*.043),(.791*s,-.914,1.408+j*.128),.012,ochre,4,.005)
    eyes((0,-.812,2.087),.357,.288)
    ball('Nose',(0,-1.062,1.826),(.168,.108,.091),ochre,8)
    smile((0,-1.063,1.543),.184)
    # The two crowns are separate so the higher one can disappear behind
    # the brim without moving the face or the local crown.
    for s in sides:
        blade((.431*s,-.513,2.414),V((.802*s,0,.585)),.263,gold)
        ball('Stone bead',(1.188*s,-.511,2.947),.111,surf,8)
    for i,c in enumerate([gold,lapis,gold]):
        block('Local crown',(0,-.458,2.391+i*.119),(1.991,.997,.132),c,.032)
    seal((0,-.953,2.527),.239,jade)
    frame('upper_crown',at(4.985,120,4.64),cue='losses',value='2',effect='raise',
          by=-.718,replaceWith='spec007:MODEL-the-double-crowned-sphinx')
    for j in range(3):
        block('High crown',U*(j*.214),(1.251-j*.312,.346,.337),gold,.05,tilt)
    seal(U*.285+F*.223,.274,lapis)
    frame('withdrawn',at(4.98,109,4.88),cue='losses',value='2',effect='reveal')
    for s in sides:
        line('Withdrawn crossing',X*s*.274-U*.243,-X*s*.274+U*.243,.048,cream)


def arch():
    fit('twin-crown-gate')
    for s in sides:
        block('Gate post',(s*1.576,0,1.171),(.75,1.12,2.311),dune[1],.065)
        for j in range(3):
            block('Lacquer band',(s*1.577,0,.379+.68*j),(.789,1.14,.132),lapis)
        seal((s*1.58,-.629,1.561),.316)
    for i,c in enumerate([lapis,gold,glaze,ochre]):
        arc('Low crown',(0,-.559,1.06),1.077+i*.121,.083,c,0,pi,u=X,v=Z,n=24)
    for j,c in enumerate([terra,lapis,gold]):
        block('Stepped lintel',(0,.07,2.471+.146*j),(4.193+.173*j,1.389,.176),c,.029)
    for i in range(-6,7):
        block('Sacred reed',(.256*i,-.711,2.614),(.12,.086,.178),pollen if i%2 else turquoise)
    for s,k,end in [(-1,'west',('losses','2')),(1,'east',('east','true'))]:
        frame(k+'_lamp',at(s*1.803,106,4.11),cue=end[0],value=end[1],effect='retire')
        sweep('Wind-cut channel',[ZERO,X*s*.759+U*.217,X*s*1.408+U*.217,X*s*1.723-U*.176],.046,gleam)
        ball('Radiant lens',ZERO,.181,glow,10)
    frame('arch_sun',at(0,138,3.771))
    p=disk(ZERO,.482,lapis)
    for s in sides:
        for i in range(7):
            blade(ZERO,X*s*(1.758-.176*i)+U*(.162-.148*i),.115,glaze if i%2 else blue)
    seal(p,.342,glaze,12)
    fit('attachment-sun-disk')
    p=disk((0,0,1.036),.956,ochre)
    for i in range(12):
        v=U*cos(i*pi/6)+X*sin(i*pi/6)
        blade(p,v*.813,.105,gold)
    frame('signal',at(7.93,160,4.876),cue='losses',value='2',effect='retire')
    disk(ZERO,.57,sun)
    for j in range(14):
        v=X*cos(tau*j/14)+U*sin(tau*j/14)
        line('Sun ray',v*.523,v*1.144,.037,glow,5,.004)
    frame('quiet_disk',at(7.93,160,4.876),cue='losses',value='2',effect='reveal')
    p=disk(ZERO,.57,lapis)
    line('Withdrawn',p-.294*(U+X),p+.294*(U+X),.073,silver)
    fit('nearest-well-chain')
    for j in range(8):
        arc('Well link',(0,0,.172+j*.211),.095,.032,gold,u=(X if j%2 else Y),v=Z,n=10,h=.152)
    for s in sides:
        line('Bifurcation',(0,0,.633),(.417*s,0,.284),.051,wood)
        ball('Counterweight',(.417*s,0,.214),.115,lapis,7)
    fit('mirage-pool')
    for j,m in enumerate([ochre,gold,lapis,turquoise]):
        oval((0,0,.076+j*.124),.781+.1*j,.446+.039*j,.151,m,20)
    oval((0,0,.521),.903,.483,.041,night,20)
    for s in sides:line('Reflection',(.104*s,-.319,.553),(.437*s,.153,.554),.029,glaze)
    fit('desert-core-relief',cue='core',value='true',effect='reveal')
    q=card((0,0,1.328),2.416,1.613,lapis)
    for i in range(-2,3):
        j=i%2
        p=q+X*i*.438+U*(.111 if j else -.139)
        block('Pylon',p,(.204,.126,.614),dune[5],.021,tilt)
        if i<2:line('Channel',p,p+X*.436+U*(.251 if not j else -.251),.028,turquoise)
    fit('sunken-temple-stair')
    for j in range(7):
        block('Step',(0,-.811+.239*j,.114+.124*j),(2.16,.29,.256+.244*j),dune[1+j%3],.028)
        block('Tread',(0,-.919+.239*j,.251+.239*j),(2.251,.075,.066),ochre)
    for s in sides:line('Lapis handrail',(1.052*s,-.931,.633),(s*1.052,.738,2.011),.059,lapis)

def station_tools():
    fit('ibis-inscription-rail')
    for i in range(4):
        block('Inscription rail',(0,0,.132+i*.163),(2.786,.623,.156),glaze if i%2 else lapis,.038)
        for j in range(11):
            p=V((-1.156+j*.219,-.328,.132+i*.163))
            barrel('Mark',p,.071,.046,gold if i==j%4 else surf,-Y,n=(3+j%3))
    fit('area-seal-mosaic')
    p=disk((0,0,.648),.641,glaze)
    for j in range(3):
        arc('Nested hexagon',p,.497-.139*j,.032,gold if j%2 else sand,u=X,v=U,n=6)
    fit('tlv-rubbing-press')
    for s in sides:block('Pillar',(s*1.074,0,.66),(.17,.479,1.296),ochre,.04)
    block('Beam',(0,0,1.219),(2.396,.438,.209),wood,.032)
    block('Piston',(0,0,.994),(.148,.192,.758),glaze,.039)
    block('Stamp',(0,0,.698),(1.704,.631,.169),lapis,.036)
    for x,w,m in [(-.798,.414,gold),(-.357,.322,turquoise),(.493,1.241,sand)]:
        block('Tablet bed',(x,-.156,.23),(w,.917,.394),m,.025)
    seal((0,-.241,1.242),.223,lapis)
    fit('dis-sundial')
    p=disk((0,0,.839),.829,lapis)
    for j in range(12):
        a=tau*j/12
        v=X*cos(a)+U*sin(a)
        line('Hour cut',p+v*.528,p+v*.694,.026,cream)
    for s in sides:needle(p,.724*s,.511,gold if s<0 else turquoise)
    mesh('Gnomon',[p-.092*X,p+U*.631,p+F*.426],[(0,1,2)],wood)
    fit('deep-carving-chisel')
    sweep('Carving handle',[(-.52,0,.261),(.323,0,1.064),(.603,0,1.517)],[.107,.128,.217],lapis,10)
    for j in range(3):
        p=V((.218+.086*j,0,.975+.129*j))
        barrel('Grip band',p,.163,.063,gold,X+Z,9)
    block('Edge',(-.513,0,.236),(.571,.579,.218),silver,.042,(0,-.774,0))
    frame('groove_comparison',at(8.674,242,1.434))
    p=card(ZERO,1.272,.521,lapis)
    for i in range(4):
        for j in range(2):
            if i<3+j:line('Incision',p+X*(.27*i-.39)+U*(.059-.21*j),p+X*(.27*i-.32)+U*(.19-.21*j),.031,sand)
    fit('llc-excavation-tray')
    for j,c in enumerate([ochre,sand,glaze,gold]):
        block('Ceramic bed',(0,0,.191+j*.272),(2.56,.89,.244),c,.039)
    # A separate observed envelope. The header is shown only after the
    # inspection reading. No IP or NQ sticker on the IS-IS greeting.
    frame('frame_cover',at(-1.658,317,.959),cue='tablet',value='true',effect='raise',by=.762)
    p=card(ZERO,2.474,.569,lapis)
    for j in sides:
        line('Folded corner',p,p+X*j*1.041+U*.241,.031,cream)
        block('Corner guard',p+X*j*1.113,(.082,.055,.411),gold,.014,tilt)
    seal(p,.202,wine)
    frame('llc',at(-1.658,321,1.009),cue='tablet',value='true',effect='reveal')
    p=card(ZERO,2.431,.566,night)
    for j,c in enumerate(['FE','FE','03','83']):
        q=front(p,-.886+j*.577,0)
        carve(q,c,.256,gleam if j<3 else turquoise,.078)
    block('PDU boundary',p+X*.567,(.028,.043,.47),silver,.008,tilt)

def temples():
    # These local relief glyphs are used only on the revealed byte row.
    alphabet['0']=['010314344341301001']
    alphabet['8']=['12223243341403120110304132']
    alphabet['3']=['0434433222','22413000']
    marks((-.179,-1.342),{
        'ibis':(-4.712,-1.51,305,506,-4.557,4.111,2.214,2.858,3.211),
        'guardian':(4.574,-1.427,895,506,5.703,4.083,2.939,5.314,3.831),
        'tray':(-2.475,-1.687,502,506,-1.664,1.727,1.566,2.818,1.972),
        'press':(1.316,-1.622,698,506,1.701,1.934,1.085,2.607,1.476),
        'dial':(-8.57,-1.533,108,506,-8.217,1.46,1.213,1.888,1.771),
        'chisel':(7.717,-1.53,1092,506,8.573,1.629,1.762,1.479,2.468),
    },mounts)
    for point in scene.objects:
        if point.get('mountId')=='spec007:PROP-desert-core-relief':
            point['cue'],point['value'],point['effect']='core','true','reveal'
    dunes()
    temples_wall()
    platforms('temple')
    arch()
    ibis()
    sphinx()
    station_tools()
