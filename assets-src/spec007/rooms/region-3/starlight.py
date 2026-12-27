# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""W09. A broken strand under the canopy. Original art CC BY 4.0."""
from carving import *


def sky():
    frame('constellations')
    horizon=col('Aqua haze','367a89',.05,.24)
    sky=col('Ultramarine','183966',.05,.38)
    block('Blue hour',(0,18,-3),(37,1,27),sky)
    for i in range(42):
        p=at(ran(-14,14),ran(145,318),15.91)
        ball('Cloud bank',p,(ran(.92,1.8),.33,ran(.36,.95)),pick([horizon,aqua,fern]),6)
    for i in range(236):
        p=at(ran(-14,14),ran(-140,328),16.1)
        r=ran(.009,.039)
        ball('Star',p,r,pick([gleam,silver,silk]),5)
        if i%11==0:
            for v in [X,U]:
                line('Flare',p-v*r*3,p+v*r*3,r*.47,white,4)
    for j in range(16):
        x = -14+j*1.83
        p = at(x,ran(110,237),11.3)
        r = ran(.23,.59)
        barrel('Far watchtower',p-Z*1.6,r,3.23,pine,n=9)
        for i in range(4):
            block('High window',p-Z*i*.61-Y*r,(.139,.052,.218),pick([gleam,jade]))
        barrel('Treetop roof',p+Z*.435,r*1.63,.934,aqua,n=10,end=.02)
        ball('Weather star',p+Z*.91,.071,glow,6)
    frame('moon_lens')
    # Curved concentric ribs over an aperture in the branches.
    p=at(0,153,8.16)
    barrel('Lens',p,3.49,.34,night,F,56).scale.y=.954
    for i,(r,t,m) in enumerate([(3.51,.149,root),(3.37,.074,brass),(3.2,.026,silver),(2.97,.039,gold)]):
        arc('Zenith rim',p+F*.234,r,t,m,u=X,v=U,n=46)
    for j in range(64):
        a=tau*j/64
        v=cos(a)*X+sin(a)*U
        line('Hour cut',p+F*.257+v*3.05,p+F*.257+v*(3.27 if j%4==0 else 3.16),.025,gleam,4)
    for j in range(106):
        a=ran(0,tau)
        v=X*cos(a)+U*sin(a)
        q=p+v*ran(.36,3.02)+F*.215
        r=ran(.008,.022)
        ball('Lens dust',q,r,silver,5)
    for j in range(20):
        a=tau*j/20
        v=X*cos(a)+U*sin(a)
        line('Silvery spoke',p+F*.22+v*2.28,p+F*.22+v*2.96,.016,silver,5)
        ball('Dew drop',p+F*.246+v*2.91,.043,silk,6)
        for r in (2.55,2.92):
            sweep('Tensioned silver',[p+F*.22+(X*cos(a+t*.15708)+U*sin(a+t*.15708))*(r-(.108 if t==1 else 0))
                     for t in (0,1,2)],.011,silver,4)
    for j in range(2):
        arc('Ecliptic',p+F*.286,3.19,.019,aqua,u=X,v=U,n=41,h=1.68+j*.47)
    for x in [-9.37,-6.23,6.37,9.37]:
        for i in sides:
            p=at(x+.41*i,296,6.88)
            sweep('Tensioned rope',[p,p+Z*2+X*.14*i,p+Z*4.2+X*.49*i],.062,wood)
    tree_edges()


def constellation():
    # Same ordering as the point-to-point reader. No destination path is
    # etched here. The light on each silk follows the disclosed installation.
    p=at(0,154,6.2)
    points={k:front(p,x,u) for k,x,u in [
        ('A',-2.04,.09),('B',-.34,.83),('C',-.72,-.559),('D',2,.61),('E',1.35,-.623)]}
    frame('orbits')
    for q in points.values():
        barrel('Resin setting',q+F*.1,.277,.149,gold,F,14)
        barrel('Glass',q+F*.19,.238,.068,ink,F,14)
    for key,q in points.items():
        carve(q+F*.236,key,.30)
    for e in ['AB','AC','CB','BD','CD','DE','CE']:
        a,b=(points[q] for q in e)
        # Pivot the two cut ends separately. The upper thread slumps out
        # of line while the lower end swings back towards the harp.
        if e=='CB':
            for i,(q,r) in enumerate([(a,b),(b,a)]):
                frame('silk_end_'+str(i),q,cue='cut',value='true',effect='turn',by=.77 if not i else .75)
                line('Half of C B',ZERO,(r-q)*.503,.021,silver)
                ball('Cut end',(r-q)*.495,.048,apricot,7)
        elif e=='AC':
            frame('unmatched',a,cue='full',value='true',effect='retire')
            for j in range(5):
                line('Missing greeting',(b-a)*j/5,(b-a)*(j+.56)/5,.016,peach)
            carve((b-a)/2+F*.061,'X',.21,apricot)
            frame('matched',a,cue='full',value='true',effect='reveal')
            line('Two neighbours',ZERO,b-a,.024,silver)
        else:
            frame('road_'+e,a)
            line('Silk',ZERO,b-a,.021,silver)
        frame('lit_'+e,a+F*.044,cue=e.lower(),value='true',effect='reveal')
        line('Route to D',ZERO,b-a,.052,silk)
    frame('broken_cross',points['C'].lerp(points['B'],.5)+F*.18,cue='cut',value='true',effect='reveal')
    carve(ZERO,'X',.423,apricot)
    frame('disclosed_pair',at(0,302,1.65),cue='web',value='split',effect='reveal')
    for s in sides:
        sweep('Fork to equal paths',[(0,0,.02),(.48*s,.13,.11),(.89*s,.02,.23)],.041,silk)
    frame('harp_packet',at(-.06,332,.74),cue='full',value='true',effect='raise',by=.22)
    packet(ZERO,.995)


def spider():
    fit('dijkstra-the-spider',True)
    # Two segments at each knee, eight separate brass bobbins.
    for s in sides:
        for i in range(4):
            a=V((s*.4,-.07,.88+i*.13))
            b=V((s*(1.07+.26*sin(i)),.27-.24*i,.73+i*.433))
            c=V((s*(1.09+.16*i),-.72+.47*i,.131+.071*i))
            line('Femur',a,b,.083,root,8,.067)
            line('Tibia',b,c,.062,wood,7,.046)
            line('Silk bobbin',c,c.lerp(b,.22),.094,gold,8)
            ball('Spool base',c,.116,scarlet,8)
            ball('Knee pin',b,.109,gleam,8)
            arc('Knee collar',b,.108,.022,brass,u=X,v=U,n=10)
    ball('Orb abdomen',(0,.34,.81),(.88,.56,.79),void,18)
    seal((0,-.195,.68),.519,ink)
    ball('Amber cheeks',(0,-.23,1.57),(.69,.511,.546),gold,16)
    eyes((0,-.623,1.737),.271,.275)
    for s in sides:
        ball('Rosy cheek',(s*.518,-.573,1.507),(.109,.069,.059),apricot,8)
        ball('Palp',(.243*s,-.752,1.361),(.113,.096,.127),cream,9)
    smile((0,-.747,1.53),.16)
    for i in range(3):
        q=V((0,-.092,2.018))
        blade(q,U*.271+X*.221*(i-1),.088,pick([bud,fern]))
    # The sock that Dijkstra mentions.
    ball('Knitted toe',(-1.012,-.641,.139),(.253,.166,.132),wine,9)
    barrel('Knitted cuff',(-1.079,-.609,.311),.178,.237,scarlet,n=10)
    barrel('Cuff trim',(-1.079,-.609,.412),.19,.068,pearl,n=10)


def osprey():
    fit('professor-osprey',True)
    for s in sides:
        for j in range(7):
            a=V((.42*s,.03,1.13))
            b=V(((1.89-j*.168)*s,.16,2.389-j*.218))
            sweep('Swept flight feather',[a,a.lerp(b,.55)+U*.34,b],[.079,.182,.017],root if j%2 else ink,7)
            line('Feather shaft',a.lerp(b,.6)+F*.15,b,.043,cream,5,.003)
        sweep('Wing leading edge',[(.18*s,.08,1.21),(.6*s,.04,2),(1.21*s,.16,2.34),(1.83*s,.193,2.407)],
              [.248,.197,.158,.023],cream,7)
        for j in range(3):
            line('Chalk fork',(.24*s,-.31,.42),((.314+j*.056)*s,-.53,.085),.046,gold)
    ball('Breast',(0,-.118,.999),(.561,.446,.695),pearl,14)
    for i in sides:
        for j in range(3): blade((i*.37,-.551,.873+j*.148),(-i*.167,0,-.16),.06,brass)
    ball('Hood',(0,-.296,1.866),(.687,.514,.581),cream,14)
    for s in sides:
        ball('Bold eye stripe',(.36*s,-.625,1.928),(.395,.225,.23),ink,11,tilt)
        line('Crest',(.33*s,-.46,2.103),(.927*s,-.316,2.443),.164,ink,8,.004)
    eyes((0,-.829,2.013),.269,.205,-.052)
    sweep('Curved bill',[(0,-.8,1.835),(0,-1.11,1.793),(0,-1.147,1.531)],[.16,.133,.013],gold,10)
    line('Chalk',(.28,-.503,.135),(-.79,-.59,.338),.064,white)
    for s in sides:ball('Claw',(s*.291,-.433,.245),(.154,.148,.177),apricot,9)


def atlas():
    fit('atlas-the-antlered-moose',True)
    for s in sides:
        ball('Hoof',(.36*s,0,.155),(.261,.3,.152),coal,9)
        barrel('Leg',(.36*s,0,.562),.185,.77,cedar)
        sweep('Antler',[(.26*s,0,2.538),(.91*s,0,3.071),(1.455*s,0,3.39)],[.152,.195,.112],wood)
        for i in range(3):
            line('Tine',((.78+.272*i)*s,0,2.958+.128*i),((.84+.347*i)*s,0,3.59+i*.09),.119,cream,7,.036)
    ball('Coat',(0,0,1.348),(.761,.588,.896),cedar,12)
    ball('Head',(0,-.1,2.461),(.781,.649,.726),wood,12)
    eyes((0,-.626,2.781),.274,.242)
    block('Muzzle',(0,-.59,2.24),(1.27,.655,.66),peach,.174)
    for s in sides:ball('Nose',(.35*s,-.925,2.353),.1,bark,7)


def charts():
    fit('canopy-orrery')
    p=V((0,0,1.276))
    for j in range(3):
        arc('Resin orbit',p,1.255-j*.114,.052,gold if j==0 else silver,
            u=X*cos(j*1.03)+U*sin(j*1.03),v=U*cos(j*1.03)-X*sin(j*1.03),h=1.22 if j==0 else .62,n=29)
    for i in range(5):
        a=tau*i/5+.37
        q=p+X*cos(a)+U*sin(a)+F*.125
        ball('Captive planet',q,.174,glow,9)
        for j in range(5):
            v=X*cos(tau*j/5)+U*sin(tau*j/5)
            line('Point',q,q+v*.318,.104,gold,4,.006)
    seal(p+F*.136,.328)
    fit('local-sky-border')
    arc('Sky boundary',(0,0,1.25),1.32,.146,cedar,u=X,v=U,n=24)
    for s in sides:seal((s*1.01,0,2.14),.204)
    fit('silver-thread-harp')
    sweep('Harp neck',[(-.54,0,0),(-.542,0,1.734),(-.28,0,1.64),(.266,0,1.601),(.595,0,1.361),(.48,0,0)],.087,gold,8)
    for i in range(7):
        x=(i-3)*.137
        line('Thread',(x,0,.15),(x,0,1.58-.221*x),.016,silk,5)
        ball('Tuning peg',(x,0,1.58-.221*x),.062,apricot,6)
    block('Bridge',(0,0,.107),(1.16,.59,.193),wood,.061)
    fit('neighbour-iris')
    p=disk((0,0,.727),.631)
    for i in range(8):
        a=i*tau/8
        blade(p,(X*cos(a)+U*sin(a))*.468,.133,fern if i%2 else moss)
    ball('Lens',p+F*.031,.189,turquoise,10)
    fit('database-star-plate')
    for s in sides:seal((s*.443,0,.62),.464,aqua)
    barrel('Matched hinge',(0,.012,.651),.055,1.28,brass)
    fit('root-telescope')
    for s in sides:line('Leg',(s*.594,0,.016),(0,0,.833),.067,brass)
    axis=V((.83,-.33,.47)).normalized()
    for u,r,l,m in [(-.61,.143,.55,ink),(-.192,.23,.72,brass),(.287,.294,.766,jade),(.66,.353,.206,gold),(.79,.292,.083,turquoise)]:
        barrel('Joined tube',Z*.872+axis*u,r,l,m,axis,16)

def balcony():
    fit('hello-pendulum-nest')
    for s in sides:
        p=disk((s*.414,-.071,1.45+.21*s),.413,cream)
        needle(p,.79*s,.295,ink)
        line('Swing',(s*.417,0,1.376),(s*.594,0,.34),.025,gold)
        ball('Bob',(s*.594,0,.34),.171,silver,8)
    fit('two-way-perch')
    for i in [-1,0,1]:
        z=1.24 if not i else .626
        p=V((i*.709,0,z))
        barrel('Roost',p/2+X*.3545*i,.068,z,cedar,n=7)
        barrel('Perch',p,.088,.711,wood,X,7)
        ball('Egg',p+Z*.156,(.147,.132,.196),pearl if i else gold,8)
    near('two-way-perch',(4.34,2.37,1.261),2.05,1.372)
    fit('description-mail-slot')
    block('Letterbox',(0,0,.505),(1.47,.591,.981),jade,.094)
    q=card((0,-.338,.654),1.16,.338)
    block('Slit',q,(.954,.043,.176),void,.02,tilt)
    block('Broad flange',q-U*.132,(1.273,.37,.07),gold,.023,tilt)
    near('description-mail-slot',(2.166,.95,.962),1.42,1.121)
    fit('bandwidth-prism')
    for s in sides:
        block('Comparator ramp',(.53*s,0,.204),(.913,.834,.231),wood,.048,(0,-.25*s,0))
        for i in range(5):block('Gauge mark',((.23+.158*i)*s,-.435,.31+.028*i),(.064,.047,.138),cream)
    for d in sides:
        top=V((0,d*.352,1.679))
        for s in sides:
            a=V((s*.839,d*.352,.42))
            b=V((-s*.839,d*.352,.42))
            c=V((s*.839,-d*.352,.42))
            line('Prism bevel',a,top,.037,gleam)
            if d==1:
                mesh('Glass facet',[a,c,(0,-.352,1.679),top],[(0,1,2,3)],aqua if s<0 else silver)
                line('Foot edge',a,c,.04,brass)
        mesh('Crystal face',[a,b,top],[(0,1,2)],ink)
        line('Prism base',a,b,.042,gold)
    line('Keel',(0,-.352,1.679),(0,.352,1.679),.033,gleam)
    for i,m in enumerate([turquoise,bud,apricot]):
        line('Light ray',(-.99,-.4,.679),(.96,-.4,1.331-i*.246),.026,m)
    fit('router-name-roost')
    barrel('Name post',(0,.059,1),.149,2,cedar,n=9)
    for i in range(3):
        p=card((.122*(-1)**i,-.158,.422+i*.586),1.032,.331,jade)
        for j in [-1,0,1]:
            barrel('Name rivet',p+X*.23*j,.079,.08,gold if j==i-1 else silver,F,n=6)
    fit('accord-ink-tree')
    for s in sides:
        sweep('Resin pen',[(.52*s,0,1.446),(.67*s,0,.628),(0,0,.379),(0,0,.07)],.123,bark)
        ball('Split nib',(.52*s,0,1.446),.154,gold,7)
    q=card((0,-.23,.558),.918,.533,cream)
    for j in range(3):
        line('Ink',q-X*.303+U*(.124-.113*j),q+X*(.31-.08*j)+U*(.124-.113*j),.019,root,5)
    ball('Accord seal',q+X*.29-U*.113,.103,wine,7)
    fit('observatory-trail-coffer')
    block('Coffer',(0,0,.313),(1.49,.794,.617),cedar,.069)
    for s in sides:block('Brass strap',(.56*s,0,.37),(.126,.82,.694),gold,.026)
    seal((0,-.42,.336),.211)

def observatory():
    marks((-1.647,-1.582),{
        'spider':(.943,-1.54,600,510,-.126,4,1.93,3.22,4.45),
        'orrery':(-4.002,-1.32,361,510,-4.31,4.82,2.46,2.76,2.69),
        'osprey':(3.79,-1.364,839,510,4.84,5.37,2.98,3.68,2.34),
        'roost':(-7.816,-1.273,123,510,-8.54,2.12,1.441,1.48,2.059),
        'prism':(7.195,-1.539,1077,510,8.04,1.27,1.32,2.07,1.63),
    },mounts)
    sky()
    floor('wood')
    platforms('wood')
    constellation()
    spider()
    osprey()
    atlas()
    charts()
    balcony()
