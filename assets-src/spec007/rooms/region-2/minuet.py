# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Masquerade. Opposing folded mansions under the paper moon."""
from atelier import *

velvet=col('Opera velvet','460f39')
violet=col('Iris silk','714277',.11)
wine=col('Velvet light','b22047',.07)
blackwood=col('Ebonised Pear','301c32')
opalescent=col('Moon glass','6bafe2',.22,.42)


def night_garden():
    frame('midnight')
    block('Night',(0,16,0),(50,.34,24),navy)
    p=V((-3.54,13.67,.566))
    for i in range(6):
        barrel('Waxed paper',p+F*.042*i,1.127-.068*i,.065,
               [blue,steel,opalescent,aqua,pearl,fire][i],F,39)
    for i in range(138):
        q=V((rand(-17,17),14.39,rand(-1.04,1.96)))
        if (q-p).length<1.49: continue
        if i%4: ball('Star',q,rand(.019,.054),white,5)
        else:
            for a in [X,U]:
                line('Star ray',q-a*.087,q+a*.087,.021,fire,4)
    for i in range(25):
        x=(i-12)*1.257
        k=rand(.485,1.441)
        spire((x,11.474,-1.158),k,teal,pick([violet,velvet,blue]))
        ball('Orchard',(x,9.331,-.271),(1.118,.984,1.171),pine,8)
    # Gilded screens and columns arranged with the same plan as the Hall.
    frame('arcs_of_night')
    for x in [-15,-10,-5,0,5,10,15]:
        y=8.842-.28*abs(x)
        arch((x,y,1.361),2.386,2.844,1.237,.323,19,[walnut,blackwood,rosewood])
        for i in range(15):
            a=pi*(i+1)/16
            q=V((x+2.515*cos(a),y-.718,1.361+3.026*sin(a)))
            block('Gilt lozenge',q,(.126,.081,.126),brass,r=(0,pi/4,0))
        for s in sides:
            q=V((x+s*2.341,y-.27,0))
            barrel('Stile',q+2.61*Z,.217,5.28,navy,n=12)
            for z in [.218,.431,1.161,1.346,3.144,3.322,3.751,4.461]:
                barrel('Collar',q+z*Z,.267,.094,gold,n=12)
            line('Inlay',q-Y*.232+Z*.51,q-Y*.232+Z*3.512,.032,brass,5)
        block('Gallery',(x,y,.238),(5,.921,.574),velvet)
        for i in range(13):
            q=V((x+(i-6)*.382,y-.433,.466))
            barrel('Baluster',q+.348*Z,.068,.674,bronze,n=7)
            barrel('Knop',q+.31*Z,.133,.138,gold,n=7)
        for z in [.543,1.164]:
            line('Handrail',(x-2.49,y-.417,z),(x+2.49,y-.417,z),.073,brass,8)


def curtains():
    frame('curtains')
    for s in sides:
        for i in range(17):
            x=s*(9.573+.389*i)
            q=V((x,3.421-.113*i,0))
            rows=[q+X*s*dx+Y*dy+Z*z for dx,dy,z in [(0,0,.054),(.54,.284,2.038),(-.07,.524,3.921),(-.718,.313,6.39)]]
            sweep('Velvet fold',rows,[.373,.235,.383,.416],pick([wine,damask,velvet]),7)
            sweep('Braid',[v-Y*.349 for v in rows],.022,brass,5)
        for j in range(2):
            pts=[V((s*(2.35+i*.412),6.013,5.431-.218*j-1.48*sin(i*pi/18))) for i in range(19)]
            sweep('Drapery',pts,.238,wine if not j else damask,8)
            sweep('Gold braid',[p-Y*.163-Z*.177 for p in pts],.054,glint,5)
            if j:
                for p in pts[1::2]:
                    line('Tassel',p-Z*.207,p-Z*.536,.027,brass,5,.09)
        for i in range(3):
            x=s*(9.683+i*2.29)
            q=V((x,1.134,0))
            for z,r,h,m in [(.268,.525,.521,walnut),(.593,.479,.153,gold),(.748,.421,.151,copper),
                            (2.981,.354,4.35,navy),(4.324,.429,.118,gold),(4.529,.536,.264,bronze),
                            (4.842,.598,.348,blackwood),(5.059,.624,.189,brass)]:
                barrel('Loge column',q+Z*z,r,h,m,n=12)
            for k in range(8):
                a=k*pi/4
                barrel('Fluting',q+Z*2.593+.341*(X*cos(a)+Y*sin(a)),.029,3.498,brass,n=5)
            for k in [1.037,1.211,2.903,3.244,4.202]:
                barrel('Band',q+Z*k,.411,.093,bronze,n=12)
            crest(q-Y*.449+Z*3.071,.373,velvet)
            lantern(q-Y*.538+Z*1.647,1.036)


def chandelier(p,k):
    p=V(p)
    line('Chain',p,p+Z*3,.026,brass,6)
    for z,r,h,m in [(.439,.096,.762,brass),(.667,.23,.174,bronze),(.216,.237,.323,fire),
                    (-.019,.268,.139,brass),(-.218,.139,.236,opalescent)]:
        barrel('Chandelier crown',p+Z*z*k,r*k,h*k,m,n=8)
    for i in range(7):
        a=i*tau/7
        v=X*cos(a)+Y*sin(a)
        q=p+v*.939*k
        sweep('Sconce',[p,p+v*.383*k-Z*.174*k,q-Z*.162*k,q+Z*.278*k],.046*k,gold)
        barrel('Candlestick',q+.364*k*Z,.061*k,.341*k,pearl,n=8)
        ball('Flame',q+.593*k*Z,(.069*k,.069*k,.149*k),fire,7)
        barrel('Prism',q-.313*k*Z,.097*k,.296*k,opalescent,n=5,end=.015)
        for j in range(4):
            t=(j+1)/5
            ball('Bead',p.lerp(q,t)+Z*k*(.553*(1-t)+.031),.051*k,glint,6)
    light('House light',p,1.144)


def dance_floor():
    frame('parquet')
    block('Foundation',(0,4.34,-.172),(47,8.861,.236),blackwood)
    for j in range(-12,13):
        for i in range(6):
            block('Parquet',(j*1.614,.681+i*1.367,-.074),(1.588,1.349,.148),[blackwood,walnut,damask][(i+j)%3],.015)
            block('Lozenge',(j*1.614,.681+i*1.367,.012),(.647,.647,.026),bronze if i%2 else velvet,r=(0,0,pi/4))
    for i in range(5):
        arc('Steps of the dance',(0,4.117,.041),8.931-.761*i,.024,brass,n=56,h=3.795-.208*i)
    for i in range(36):
        a=i*tau/36
        block('Star of the court',(8.582*cos(a),4.117+3.666*sin(a),.062),(.139,.139,.027),glint,r=(0,0,pi/4))
    for i in range(5):
        y=5.774+i*.294
        block('Dais',(0,y,.112+i*.217),(6.665-i*.296,.916,.222+i*.218),velvet,.029)
        block('Nosing',(0,y-.451,.204+i*.324),(6.665-i*.296,.082,.049),brass,.017)
    frame('lamplighters')
    for s in sides:
        for x in [4.813,7.779,11.034]:
            chandelier((x*s,4.581,4.187+.214*sin(x)),.94)


def prince():
    fitted('prince-ripley-ii',True)
    citron=col('Prince citron','ddd838')
    for s in sides:
        p=V((s*.417,0,.036))
        line('Satin hose',p,p-X*s*.189+Z*1.036,.179,lime,8,.228)
        ball('Slipper',p-Y*.213+Z*.117,(.292,.446,.141),damask,10)
        for i in range(3):
            ball('Sticky toes',p-Y*.557+X*(i-1)*.146+Z*.092,.098,citron,8)
        arc('Shoe buckle',p-Y*.425+Z*.22,.12,.027,glint,u=X,v=U,n=9)
    ball('Dress coat',(0,0,1.26),(.681,.597,.837),blue,15)
    for i in range(4):
        ball('Ruff',(0,-.523,1.371+i*.149),(.376,.205,.117),pearl,11)
    for s in sides:
        q=V((.583*s,.038,1.738))
        a=q+X*s*.306+Z*(.403 if s==1 else -.339)
        b=q+X*s*.604+Z*(.189 if s==1 else -.615)
        sweep('Sleeve',[q,a,b],[.251,.191,.148],blue,8)
        ball('Epaulette',q,(.297,.374,.212),brass,10)
        ball('Cuff',b,(.173,.211,.183),pearl,10)
        for i in range(3):
            q=b-Y*.216+Z*(i-1)*.117
            line('Finger',b,q,.051,citron,5)
            ball('Sticky pad',q,.068,lime,6)
    p=V((-.086,0,2.357))
    ball('Citron frog',p,(.952,.678,.555),citron,19,tilt)
    for s in sides:
        q=pnt(p,s*.5,.192,.368)
        ball('Domino',q,(.49,.238,.442),velvet,15,tilt)
        arc('Gilt eye',q+.201*F,.389,.026,brass,u=X,v=U,n=17,h=.348)
        for j in range(3):
            v=s*X*.266
            line('Filigree',q+v,q+v*(2.061+j*.25)+U*(j-1)*.236,.144,velvet,6,.014)
    eyes(pnt(p,0,.191,.59),.491,.289,teal)
    ball('Mask bridge',pnt(p,0,.24,.711),(.193,.118,.103),velvet,9,tilt)
    smile(pnt(p,0,-.158,.671),.641,.144)
    for s in sides:
        ball('Nostril',pnt(p,s*.106,-.074,.678),.037,teal,7)
    a=V((.401,.08,2.821))
    for i in range(9):
        q=a+V((.069*i,.011*i,.074*i))
        line('Ostrich plume',q,q+V((.289,.041,.133)),.091,peach if i%2 else wax,6,.015)
    line('Quill',a,a+V((.626,.057,.725)),.022,glint,5)
    crest(a-Y*.226,.201,wine)
    for s in sides:
        ball('Cravat',(s*.169,-.658,1.717),(.196,.131,.151),wine,8)
    ball('Tie pin',(0,-.792,1.702),.102,glint,9)


def summy():
    """A fixed marionette, part of the set. No independent model slot."""
    frame('summy',(-3.46,3.351,.258))
    pecan=col('Pecan','b65332')
    tail=[(.231,.569,.508),(.879,.572,.697),(1.34,.648,1.664),(1.181,.692,2.396),
          (.697,.671,2.604),(.582,.612,2.216)]
    sweep('Brush',tail,[.161,.344,.421,.486,.327,.152],wood,11)
    sweep('Cream tip',[(x,y-.311,z) for x,y,z in tail[2:]],[.127,.186,.161,.067],bone,7)
    ball('Satin coat',(0,0,.731),(.786,.581,.817),pecan,15)
    ball('Belly',(0,-.317,.768),(.542,.411,.723),bone,12)
    p=V((0,0,1.704))
    ball('Chestnut squirrel',p,(.867,.714,.701),pecan,17)
    for s in sides:
        q=V((.514*s,-.113,2.189))
        for j,m in enumerate([wood,peach]):
            line('Ear',q+j*F*.097,q+X*s*.257+Z*(.602-j*.091)+j*F*.105,.283-j*.124,m,8,.036)
        ball('Cheek',pnt(p,.343*s,-.153,.507),(.457,.304,.255),bone,12,tilt)
        ball('Tooth',pnt(p,.059*s,-.287,.766),(.063,.057,.12),pearl,7,tilt)
        q=V((s*.661,-.073,1.037))
        line('Sleeve',q,q+X*.315*s-Y*.441,.167,velvet)
        ball('Mitten',q+X*.337*s-Y*.481,.193,pecan,10)
        ball('Foot',(s*.451,-.323,.148),(.221,.332,.146),wood,9)
    eyes(pnt(p,0,.142,.547),.364,.251,wood)
    ball('Chestnut nose',pnt(p,0,-.074,.791),(.126,.149,.084),night,10,tilt)
    p=V((0,-.763,1.083))
    for i in range(9):
        q=pnt(p,(i-4)*.199,.079*cos(i*.674))
        block('Accordion crease',q,(.229,.051,.442),vellum if i%2 else stone,.009,(-asin(S),0,.394*(-1)**i))
    crest(p+F*.102,.161,cherry)


def manors():
    fitted('separated-ballroom')
    block('Theatre apron',(0,0,.162),(4.381,1.374,.271),velvet,.039)
    for s in sides:
        block('Screen',(.271*s,.374,1.018),(.556,.273,1.676),teal,.044)
        spire((s*.288,.293,.511),.733,stone,teal)
    # Two heraldic paper mansions open apart. Behind them the middle estate has its own colour.
    for s in sides:
        frame('estate_'+('east' if s>0 else 'west'),(.111+s*.932,6.523,1.385),
              cue='unfolded',value='true',effect='across',by=s*.663,
              replaceWith='spec007:PROP-separated-ballroom')
        for j in range(7):
            q=V(((j-3)*.226,.127*(j%2),.667))
            block('Fold',q,(.279,.047,1.333),vellum if j%2 else bone,r=(0,0,(-1)**j*.54))
            for z in (.381,.869):
                block('Cut-out',q-.139*Y+Z*(z-.667),(.094,.043,.249),velvet)
        for side in sides:
            line('Slate roof',(0,0,1.931),(side*.909,0,1.227),.09,brass,6)
        mesh('Folded attic',[(-.839,0,1.284),(.839,0,1.284),(0,0,1.948)],[(0,1,2)],cherry if s<0 else teal)
        crest((0,-.164,1.44),.216,wine if s<0 else blue)
        for side in sides:
            spire((side*.782,0,.349),.708,wood,damask if s<0 else teal)
    fitted('return-minuet-floor')
    for r,h,m in [(1.38,.214,brass),(1.29,.246,velvet),(.875,.294,wood)]:
        barrel('Parquet turntable',(0,0,h*.5),r,h,m,n=28).scale.y=.473
    for s in sides:
        for j in range(4):
            ball('Slipper track',(s*(.411+.203*j),-.206+j*.139,.341),(.07,.134,.048),glint,7)
    frame('invitation',(.08,.312,.693))
    packet((0,0,0),1.14)
    frame('swing_card',(.08,.281,1.187),cue='phase',value='proven',effect='turn',by=pi)
    line('Dancing spindle',(-.459,0,0),(.459,0,0),.036,gold)
    for s in sides:
        line('Answer pawl',(.467,0,0),(.272,0,s*.118),.031,fire)


def stations():
    fitted('revision-cloakroom')
    block('Wardrobe',(0,0,1.381),(2.373,1.389,2.711),rosewood,.093)
    for s in sides:
        p=V((s*.563,-.667,1.336))
        block('Cedar door',p,(1.087,.177,2.567),wood,.034)
        block('Velvet inset',p-.118*Y,(.941,.096,2.163),velvet,.021)
        for i in range(3):
            q=p-Y*.196+Z*(i-1)*.66
            for j in sides:
                ball('Domino mask',q+X*j*.182,(.183,.094,.156),violet if s<0 else teal,8,tilt)
                ball('Piercing',q+X*j*.163+F*.079,(.091,.061,.064),glint if i else ink,7,tilt)
    fitted('passive-pond-grate')
    barrel('Pool',(0,0,.123),1.281,.239,brass,n=25).scale.y=.54
    barrel('Pool',(0,0,.242),1.172,.041,jade,n=25).scale.y=.537
    for k in range(9):
        x=(k-4)*.251
        d=.52*sqrt(1-(x/1.193)**2)
        line('Pond grate',(x,-d,.294),(x,d,.294),.041,navy,6)
        line('Reed',(x,d,.269),(x*1.09,d,1.081+.249*cos(k*1.257)),.024,sage,5)
        ball('Reed mace',(x*1.09,d,1.154+.249*cos(k*1.257)),(.059,.055,.186),copper,7)
    fitted('summary-fan')
    for k in range(11):
        t=.34+2.449*k/10
        line('Fan fold',(0,-.07,.23),(.757*cos(t),0,.758+1.107*sin(t)),.039,glint if k%2 else wine,5,.161)
    crest((0,-.146,.348),.262)
    fitted('boundary-folding-table')
    for s in sides:
        block('Leaf',(s*.691,0,.932),(1.428,1.22,.193),wood,.039,(0,s*.101,0))
        for side in sides:
            barrel('Table leg',(s*1.174,side*.481,.451),.102,.908,bronze,n=8)
    block('Folio',(0,0,1.087),(2.17,.977,.083),vellum,.021)
    for k in range(7):
        block('Fold mark',((k-3)*.276,0,1.147),(.047,.776,.033),wine if k%2 else blue)
    fitted('domino-mask-cutter')
    block('Seal base',(0,0,.169),(1.102,.661,.324),wood,.029)
    barrel('Die',(0,0,.711),.119,1.032,silver,n=9)
    for z in [.311,.878,1.146]:
        barrel('Clamp',(0,0,z),.302,.149,brass,n=10)
    ball('Handle',(0,0,1.241),(.481,.166,.129),cherry,10)
    fitted('middle-lords-roulette')
    p=V((0,0,1.076))
    barrel('Roulette',p,1.082,.241,bronze,F,24)
    for i in range(18):
        v=X*cos(i*tau/18)+U*sin(i*tau/18)
        line('Slot',p+F*.19+v*.416,p+F*.192+v*.952,.062,cherry if i%2 else navy,5,.173)
        ball('Number',p+v*.819+F*.361,.041,pearl,7)
    crest(p+F*.317,.531,velvet)
    ball('Ivory ball',p+X*.621+U*.382+F*.48,.113,pearl,9)
    fitted('advisory-dance-card')
    card((0,0,.785),1.953,1.273,vellum)
    for k in range(4):
        q=pnt((0,0,.785),(k-1.5)*.426,-.211,.192)
        if k<3: ball('Dot',q+X*.216-U*.119,.037,ink,7)
        arc('Zero',q,.107,.032,ink,u=X,v=U,h=.158,n=12)
    a=pnt((0,0,.785),.718,.213,.192)
    line('Arrow',a-X*1.42,a,.046,cherry)
    for s in sides:
        line('Nib',a,a-X*.308+U*s*.171,.057,cherry)


def exit_gallery():
    fitted('multicast-invitation-horn')
    sweep('Horn',[(-.449,0,1.713),(-.926,0,.874),(-.744,0,.372),(-.243,0,.313),
                  (.352,0,.587),(.39,0,1.241),(.402,-.182,1.804)],
          [.06,.13,.163,.199,.249,.318,.501],gold,10)
    for r,h,d,m in [(.769,.419,.126,brass),(.826,.139,.34,glint),(.711,.063,.421,bronze),(.426,.037,.468,night)]:
        barrel('Flare',pnt((.402,-.18,1.799),0,0,d),r,h,m,F,20)
    q=pnt((.402,-.18,1.799),0,0,.489)
    arc('Lip',q,.636,.024,glint,u=X,v=U,n=24)
    for i in range(12):
        v=cos(i*pi/6)*X+sin(i*pi/6)*U
        line('Petal vein',q+.429*v,q+.626*v,.012,brass)
    for j in range(3):
        barrel('Valve',(-.189+.202*j,0,.947),.067,.869,bronze,n=8)
        barrel('Key',(-.189+.202*j,0,1.381),.093,.085,pearl,n=8)
    fitted('door-usher-automaton')
    barrel('Stanchion',(0,0,.792),.193,1.542,bronze,n=9)
    for z in [.117,.377,1.316]:
        barrel('Stanchion ring',(0,0,z),.357,.132,gold,n=11)
    ball('Glove',(0,0,1.699),(.337,.239,.429),vellum,10)
    for j in range(5):
        x=(j-2)*.137
        line('Finger',(x,0,1.813),(x*1.65,0,2.349-abs(x)*.982),.081,vellum,7)
    fitted('observatory-stair-winch')
    barrel('Newel',(0,0,1.351),.172,2.712,brass,n=10)
    toothwheel((0,-.183,1.098),.793)
    lantern((0,0,2.492),.871)
    frame('stairs',(8.318,6.458,.226),cue='phase',value='proven',effect='reveal')
    for i in range(15):
        t=i*.492
        block('Spiral stair',(cos(t)*.872,sin(t)*.811,.264+i*.194),(.821,.481,.108),brass,.021,(0,0,t))
        line('Spindle',(cos(t)*1.194,sin(t)*1.151,.264+i*.194),
             (cos(t)*1.194,sin(t)*1.151,.811+i*.194),.031,gold,6)
    sweep('Spiral stair rail',[(cos(i*.492)*1.194,sin(i*.492)*1.151,.811+i*.194) for i in range(15)],.055,glint)


def ballroom():
    marks((-2.292,-1.281),{
        'prince':(1.817,-1.336,498,510,.104,3.08,1.847,4.301,5.257),
        'summy':(-4.313,-1.386,282,510,-3.476,3.48,1.819,2.871,2.917),
        'pond':(-7.121,-1.328,96,510,-7.65,1.85,.791,2.783,1.77),
        'horn':(7.934,-1.427,1094,510,6.53,3.46,1.977,2.47,2.608),
        'roulette':(2.576,-1.179,698,510,3.48,3.24,1.468,2.329,2.289),
        'card':(6.563,-1.163,890,510,5.18,.93,1.053,2.06,1.619)
    },mounts)
    night_garden()
    curtains()
    dance_floor()
    frame('stage_sills')
    for key in mounts:
        pad(key.split('-',1)[1],key.startswith('spec007:MODEL'),velvet)
    barrel('Marionette landing',(-3.46,3.35,.116),1.414,.249,wood,n=26).scale.y=.728
    prince()
    summy()
    manors()
    stations()
    exit_gallery()
    promenade('silk')
