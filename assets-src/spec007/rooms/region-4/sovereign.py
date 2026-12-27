# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Sovereign Realms. Four original native stage designs under CC BY 4.0.
Run from Blender with -- W13, W14, W15 or W16. See README.md.
The room code extends the Borderlands workshop, with its orthographic camera.
"""
from pathlib import Path
from math import asin, cos, pi, sin, sqrt, tau
from random import Random
import json
import sys

here = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(here.parent/'stage'))
from model import (begin, col, frame, save, marks, mesh, panels, barrel, line, sweep,
                   ball, arc, block, light, V, X, Y, Z, F, U, S, sides)

name = sys.argv[sys.argv.index('--') + 1]
mounts = json.loads((here/'mounts.json').read_text())[name]
used = set()
rng = Random(70400 + int(name[1:]))
pick, ran = rng.choice, rng.uniform
scene = begin(name)
zero = V((0, 0, 0))
face = (-asin(S),0,0)
# Dye book. One palette across four different theatres.
plum = col('Plum silk','542c60')
red = col('Madder','b44243')
reed = col('Dyed reed','da953d')
rose = col('Potters clay','e3bbae')
ink = col('India ink','191631')
shade = col('Silk in shadow','31203c')
char = col('Lacquer ground','52253a')
wood = col('Burnished wood','8d4137')
cedar = col('Cut cedar','c46c43')
cherry = col('Lacquered cherry','972e40',.17)
violet = col('Velvet','763974')
saffron = col('Saffron','ff982e',0,.12)
coral = col('Vermilion','f65942',0,.08)
silk = col('Rose silk','db5881')
orchid = col('Lilac','d893e5',0,.19)
stone = col('Twilight','785374')
blue = col('Lapis','42378d',.09)
indigo = col('Indigo crest','383888',0,.25)
sky = col('Sky ribbon','49b3cd',.17,.24)
jade = col('Copper patina','147978',.22)
teal = col('Peacock','124656',.26)
celadon = col('Celadon','6dd7bd',.11,.26)
aqua = col('Enchanted inlay','89faf3',.02,.76)
bone = col('Ivory','ffe7bc',0,.17)
cream = col('Pearl','fff8e6',.11,.33)
paper = col('Vellum','ffe3a2',0,.32)
brass = col('Cast brass','ba6835',.55)
gold = col('Gilt','ffc65b',.5,.14)
glint = col('Leaf gold','ffe080',.32,.47)
fire = col('Lantern','ffbd56',.06,1.62)
white = col('Polished highlight','fff3c9',0,1.2)
leaves = col('Palm leaf','2e7b57')
sprout = col('New leaf','8fbc47')
pale = col('Celadon silk','addfbc')
brown = col('Walrus fur','a25246')
auburn = col('Cinnamon','c76131')
bronze = col('Russet','96432b')
slate = col('Pigeon grey','7596ae')
stonework = [col('Terracotta '+str(i),c) for i,c in enumerate(
    ('83515b','81464b','a04f47','9b544e','965648','af604a','86454b'))]


def origin(slug):
    return V(mounts['spec007:'+slug][:3])


def fitting(slug, **meta):
    """Retire the integrated furnishing only when its registered model arrives."""
    key = 'spec007:'+slug
    used.add(key)
    frame(slug.lower().replace('-','_'), mounts[key][:3], replaceWith=key, **meta)
    return mounts[key][3:6]


def nearby(slug,p,w,h):
    frame('near_'+slug.replace('-','_'), p, nearby='spec007:PROP-'+slug, size=[w,h])


def loom(n,p,profile,m,count=14,ys=1):
    """Turned profile (height, radius), open if the cross-section is open."""
    vertices=[V(p)+V((r*cos(i*tau/count),ys*r*sin(i*tau/count),z))
              for z,r in profile for i in range(count)]
    return mesh(n, vertices, panels(count,len(profile)), m, smooth=True)


def oval(n,p,rx,ry,h,m,count=20):
    o=barrel(n,p,rx,h,m,n=count)
    o.scale.y=ry/rx
    return o


def at(p,x=0,z=0,d=0):
    return V(p)+X*x+U*z+F*d


def kite(n,p,w,h,m,u=X,v=U):
    p=V(p)
    return mesh(n,[p-u*w,p-v*h,p+u*w,p+v*h],[(0,1,2,3)],m)


def star(p,r,m=glint,points=8):
    p=V(p)
    ring=[p+(X*cos(i*pi/points)+U*sin(i*pi/points))*r*(.51 if i%2 else 1)
          for i in range(2*points)]
    mesh('Star on silk', [p+F*.03]+ring, [(0,i+1,(i+1)%len(ring)+1) for i in range(len(ring))],m)


def floret(p,r,m=jade):
    p=V(p)
    barrel('Stamped seal',p,r,.067,gold,F,16)
    barrel('Fired enamel',p+F*.045,.82*r,.044,m,F,16)
    star(p+F*.071,r*.76)
    barrel('Stone setting',p+F*.108,.2*r,.052,coral,F,7)


def nail(p,r=.042,m=gold):
    ball('Nail',p,r,m,6)


def braid(n,pts,r,m=gold):
    return sweep(n,pts,r,m,5)


def pendant(p,k=1,gem=fire):
    p=V(p)
    loom('Blown lamp',p,[(-.31*k,.027*k),(-.17*k,.179*k),(.068*k,.205*k),(.25*k,.084*k)],gem,8)
    for z,r,h,m in ((-.33,.048,.152,glint),(-.20,.166,.058,brass),(.23,.135,.074,gold),(.30,.055,.092,glint)):
        barrel('Lantern cap',p+Z*z*k,r*k,h*k,m,n=8)
    for i in sides:
        line('Lamp rib',p+X*i*.149*k-Z*.19*k,p+X*i*.103*k+Z*.23*k,.019*k,brass,5)


def column(p,k,h,m=teal):
    p=V(p)
    barrel('Shaft',p+Z*h/2,k*.16,h,m,n=12,end=k*.136)
    for z,r,length,metal in [(0,.28,.21,brass),(.17,.234,.08,gold),(.31,.17,.28,wood),(.48,.189,.055,gold),
            (h-.38,.167,.067,glint),(h-.21,.21,.23,brass),(h-.067,.282,.134,gold)]:
        barrel('Moulding',p+Z*(z+.04),r*k,length,metal,n=10)
    for i in sides:
        line('Gilt flute',p+V((i*.082*k,-.13*k,.49)),p+V((i*.065*k,-.122*k,h-.34)),.018*k,gold,4)


def furniture(exclude=()):
    """Ground every contact. Stacked objects have a separate bearing surface."""
    frame('fitted_lacquer_plinths')
    for key,(x,y,z,w,d,h,station) in mounts.items():
        if key.split(':')[1] in exclude: continue
        if z>.5:
            # Domed columns and central aprons. The book room uses square cabinets.
            if name=='W15':
                block('Cabinet',(x,y,z/2),(w*.91,d*.88,z),char,.039)
                for i in sides:
                    block('Leaf',(x+i*w*.221,y-d*.449,z*.47),(w*.41,.049,z*.66),wood,.02)
                    nail((x+i*.088,y-d*.49,z*.47))
            else:
                oval('Fluted base',(x,y,z*.46),w*.421,d*.47,z*.92,plum if name!='W16' else wood,14)
                oval('Skirt',(x,y,.079),w*.48,d*.532,.132,brass,14)
                for i in range(-2,3):
                    a=i*pi/5
                    line('Stave',(x+w*.416*sin(a),y-d*.466*cos(a),.08),
                         (x+w*.416*sin(a),y-d*.466*cos(a),z-.08),.041,brass,5)
        thick=min(z,.49)
        oval('Tread',(x,y,z-.5*thick),w*.548,d*.57,thick,teal if name!='W14' else char)
        oval('Gilt band',(x,y,z-.29*thick),w*.555,d*.577,.21*thick,gold)
        oval('Platform',(x,y,z-.091*thick),w*.543,d*.56,.182*thick,wood if name!='W16' else leaves)
        oval('Contact',(x,y,z+.002),w*.412,d*.37,.004,shade,16)
        if w>1.6:
            for j in range(-2,3):
                nail((x+w*.55*sin(j*.414),y-d*.57*cos(j*.414),z-.68*thick),min(.039,thick*.18))


def floor(border=plum,mat=stonework):
    """Tile beyond the camera and wrap a real brass inlay around the promenade."""
    frame('terrace')
    block('Mortar bed',(0,-1,-.16),(45,23,.25),shade)
    for j in range(-7,6):
        for i in range(-9,10):
            x=i*1.74+(j%2-.5)*.87
            y=j*.864
            block('Laid slab',(x,y,-.054),(1.717,.842,.106),pick(mat))
            if abs(x)<10 and y<.1:
                for _ in range(3):
                    block('Vein',(x+ran(-.63,.61),y+ran(-.33,.33),.001),(ran(.03,.27),.022,.004),pick(mat))
    for y in [-3.04,-2.61,-.21]:
        block('Piping',(0,y,.003),(32,.04,.007),gold)
    block('Aisle border',(0,-2.82,.006),(32,.365,.012),border)
    for i in range(-28,29):
        kite('Woven diamond',(i*.48,-2.82,.016),.193,.137,glint if i%4==0 else rose,X,Y)
        if i%4==0: kite('Silk centre',(i*.48,-2.82,.021),.096,.074,border,X,Y)
    for i in range(-3,4):
        for j in [-1,0,1]:
            kite('Joint',(i*3.48,j*.864-.43,.006),.069,.107,reed,X,Y)


def borderposts(m=cherry,gem=fire):
    frame('doorposts')
    for i in sides:
        for j in range(3):
            x=i*(10.36+j*1.74)
            column((x,-1.07,0),1.69,8.8,m)
            for z in (1.64,3.88,6.12,8.36):
                floret((x,-1.36,z),.253,m)
                barrel('Pillar band',(x,-1.07,z),.296,.19,gold,n=12)
            line('Braided bracket',(x,-1.15,4.99),(x-i*.605,-1.15,4.99),.063,gold)
            line('Lamp cord',(x-i*.594,-1.15,5),(x-i*.594,-1.15,4.3),.02,brass)
            pendant((x-i*.594,-1.15,3.92),1.34,gem)
            barrel('Low rail',(x,-2.22,.51),.198,1.02,m,n=10)
            barrel('Bowl',(x,-2.22,1.04),.27,.137,gold,n=10)
            pendant((x,-2.22,1.45),1.33,gem)
            for z in (.19,.72,1.04):
                line('Balustrade',(x,-2.22,z),(x+i*1.74,-2.22,z),.063,wood)


def horizon(colors):
    frame('distant_sky')
    for j in range(len(colors)-1):
        a,b=colors[j:j+2]
        A=tuple(int(a[i:i+2],16) for i in [0,2,4])
        B=tuple(int(b[i:i+2],16) for i in [0,2,4])
        for step in range(9):
            code=''.join('%02x'%round(x+(y-x)*step/9) for x,y in zip(A,B))
            m=col('Sky wash '+code,code,0,.46)
            block('Painted sky',(0,21,-7.5+2.36*j+2.36*step/9),(48,.175,.265),m)


def eye(p,r,iris=teal):
    p=V(p)
    ball('Eyeliner',p,(r*1.13,r*.91,r*1.23),ink,12)
    ball('Eye',at(p,0,.015,.061*r),(r*1.02,r,r*1.149),cream,12)
    barrel('Iris',at(p,0,0,.96*r),r*.804,r*.18,iris,F,14)
    barrel('Pupil',at(p,0,0,1.084*r),r*.571,r*.106,ink,F,12)
    ball('Catchlight',at(p,-.32*r,.32*r,1.195*r),r*.268,white,7)
    ball('Spark',at(p,.324*r,-.264*r,1.15*r),r*.093,white,6)


# A narrow alphabet of carved strokes for physical instruments. No external fonts.
strokes={
    '2': ['04 24 22 02 00 20'],
    '1': ['02 14 10','00 20'],
    '0': ['00 04 24 20 00'],
    '/': ['00 24'],
    's': ['23 03 02 22 20 00'],
    'A': ['00 14 20','01 21'],
    'T': ['04 24','14 10'],
    'N': ['00 04 20 24'],
    'O': ['00 04 24 20 00'],
    'P': ['00 04 24 22 02'],
    'Q': ['00 04 24 20 00','11 30'],
    'E': ['20 00 04 24','02 22'],
    'C': ['20 00 04 24'],
    'H': ['00 04','02 22','20 24'],
    'R': ['00 04 24 22 02','12 20'],
    'D': ['00 04 14 23 21 10 00'],
    'L': ['04 00 20'],
    'U': ['04 00 20 24'],
    'M': ['00 04 12 24 20'],
    'I': ['00 20','10 14','04 24'],
    'G': ['24 04 00 20 22 12'],
    ' ': []
}


def glyph(p,word,h,m=paper):
    if word=='B':
        p=V(p)
        line('B spine',at(p,-h*.3,-h*.61),at(p,-h*.3,h*.61),.081*h,m)
        for z,rx in [(-.265,.36),(.274,.32)]:
            pts=[at(p,-.3*h,h*(z+.269))]
            pts.extend(at(p,h*(-.062+rx*cos(j*pi/6)),h*(z+.269*sin(j*pi/6))) for j in range(3,-4,-1))
            pts.append(at(p,-.3*h,h*(z-.269)))
            braid('B bowl',pts,.083*h,m)
        return
    if word=='s':
        braid('S', [at(p,h*x,h*z) for x,z in [( .213,.268),(.065,.364),(-.126,.331),
              (-.231,.181),(-.094,.036),(.132,-.047),(.227,-.191),(.104,-.34),(-.137,-.354),
              (-.261,-.254)]],h*.071,m)
        return
    for i,c in enumerate(word):
        if c in ('B','s'):
            glyph(at(p,h*.865*(i-(len(word)-1)/2)),c,.889*h,m)
            continue
        for path in strokes[c]:
            pts=[at(p,h*(.865*(i-(len(word)-1)/2)+(int(x)-1)*.25),h*(int(z)-2)*.25)
                 for x,z in path.split()]
            for a,b in zip(pts,pts[1:]):
                line('Letter '+c,a,b,.076*h,m,6)


def panel(p,w,h,m=teal):
    p=V(p)
    for d,b,material in [(0,.12,ink),(.047,.073,gold),(.095,0,m)]:
        block('Framed plaque',p+F*d,(w+b,.08,h+b),material,.019,face)
    return p+F*.165


def envelope(p,w,seal=red):
    p=V(p)
    block('Folded letter',p,(w,.081,w*.623),paper,.026,face)
    for i in sides:
        line('Fold',at(p,i*w*.481,w*.279,.046),at(p,0,-.026,.046),.025,char,5)
    barrel('Wax seal',at(p,0,-.038,.067),w*.11,.045,seal,F,12)
    star(at(p,0,-.038,.094),w*.082,glint,5)


def phoenix():
    fitting('MODEL-border-guardian-phoenix')
    # Vertical landing with a white forked tail and flared indigo pinions.
    for i in sides:
        for k in range(6):
            ext=1.73-k*.183
            tip=V((i*ext,.21,2.48-k*.277))
            root=V((i*.27,.045,.98-k*.067))
            braid('Spreading quill',[root,(root+tip)*.5-X*i*.21,(root+tip*3)*.25-X*i*.14,tip],
                  [.133,.227,.146,.01],blue if k%2 else indigo)
            braid('Flight marking',[(root+tip)*.5-X*i*.21-Y*.244,(root+tip*3)*.25-X*i*.14-Y*.145,tip],
                  [.055,.099,.005],sky if k%2 else orchid)
        for j in range(3):
            ball('Wing covert',(i*(.46+.155*j),-.057,1.03+j*.12),(.16,.22,.319),jade if j%2 else sky,9,(0,i*.41,0))
        braid('White train',[(0,.22,.84),(i*.38,.02,.24),(i*.97,-.11,.132),(i*1.51,-.185,.367)],
              [.12,.156,.107,.004],cream)
        line('Talon',(i*.206,-.12,.479),(i*.29,-.29,.128),.078,gold)
        ball('Foot',(i*.293,-.37,.094),(.173,.189,.091),gold,8)
    ball('Body',(0,-.065,1.045),(.566,.43,.813),blue,15)
    ball('Breast',(0,-.317,1.07),(.36,.258,.599),orchid,12)
    ball('Neck',(0,0,1.592),(.336,.346,.534),indigo)
    floret((0,-.562,1.22),.216,cherry)
    ball('Cheeks',(0,-.095,1.976),(.61,.482,.586),indigo,16)
    for i in sides:
        eye((i*.267,-.492,2.084),.211,brown)
        braid('Brow',[(i*.104,-.563,2.299),(i*.361,-.561,2.363),(i*.712,-.365,2.651)],
              [.035,.061,.004],cream)
    for j in range(-1,2):
        braid('Hooked crest',[(j*.203,.06,2.28),(j*.344,.115,2.791-.09*abs(j)),
              (j*.43,-.127,2.995-.151*abs(j)),(j*.407,-.303,2.874-.172*abs(j))],
              [.087,.107,.061,.008],gold if j==0 else sky)
    braid('Hooked beak',[(0,-.484,1.967),(0,-.699,1.948),(0,-.81,1.823),(0,-.739,1.705)],
          [.149,.164,.118,.01],saffron)


def baron():
    fitting('MODEL-baron-von-bgp')
    # Heavy flippers, stiff brocade collar, two ivory tusks and a split moustache.
    for i in sides:
        ball('Foot',(i*.52,-.16,.16),(.39,.476,.183),shade,11)
        ball('Shoe tip',(i*.579,-.497,.179),(.25,.237,.153),brass,8)
    ball('Brocade coat',(0,.03,1.001),(1.111,.714,.952),violet,17)
    ball('Velvet waistcoat',(0,-.353,1.02),(.603,.462,.793),red,13)
    for i in sides:
        braid('Gilt lapels',[(i*.182,-.77,1.22),(i*.467,-.65,1.426),(i*.753,-.28,1.767)],
              [.066,.134,.048],reed)
        ball('Velvet sleeve',(i*.95,.01,1.068),(.311,.369,.57),plum,11,(0,i*(-.49 if i<0 else .68),0))
        if i<0:
            ball('Cuff',(-1.14,-.15,.762),(.191,.313,.16),gold,9)
            ball('Flipper',(-1.222,-.273,.651),(.24,.241,.173),brown,9)
        else:
            ball('Cuff',(1.129,-.092,1.34),(.219,.347,.145),gold,9)
            ball('Flipper',(1.235,-.122,1.516),(.218,.264,.229),brown,9)
            block('Passport',(1.44,-.349,1.611),(.483,.096,.666),jade,.04,(0,.19,0))
            floret((1.438,-.422,1.642),.156,plum)
    for z in [.499,.743]:
        braid('Abacus belt',[(-.907,-.382,z+.107),(-.446,-.695,z),(0,-.83,z-.02),(.505,-.711,z),(.897,-.397,z+.112)],.033,gold)
    for i in range(-4,5):
        x=i*.177
        ball('Bead',(x,-.853+.55*x*x,.608+.108*x*x),(.08,.102,.109),gold if i%3 else celadon,7)
    ball('Walrus',(0,0,1.994),(.929,.718,.747),brown,18)
    for i in sides:
        eye((i*.341,-.581,2.261),.216,teal)
        braid('Alert eyebrow',[(i*.126,-.537,2.503),(i*.37,-.512,2.607),(i*.584,-.456,2.557)],
              [.027,.068,.034],bone)
        ball('Cheek',(i*.437,-.504,1.872),(.388,.292,.326),auburn,11)
        braid('Tusk',[(i*.475,-.669,1.735),(i*.521,-.728,1.407),(i*.668,-.77,1.185),(i*.778,-.811,1.103)],
              [.116,.092,.056,.011],cream)
        for j in range(4):
            braid('Moustache',[(i*.049,-.819,1.979-j*.073),(i*.347,-.859,1.913-j*.058),
                  (i*.711,-.751,1.934-j*.071),(i*(.975-j*.041),-.65,2.122-j*.118)],
                  [.041,.072,.053,.008],paper if j%2 else bone)
    ball('Nose',(0,-.794,2.058),(.205,.158,.155),shade,11)
    ball('Gloss',(-.045,-.912,2.125),(.069,.038,.039),rose,7)
    ball('Turban',(0,.027,2.667),(.735,.632,.282),plum,14)
    for i in sides:
        ball('Silk folds',(i*.237,-.148,2.696),(.491,.465,.202),violet,11,(0,-i*.23,0))
    floret((0,-.601,2.783),.214,teal)
    nail((0,-.687,2.807),.084,aqua)


def porter():
    fitting('MODEL-porter-the-pigeon')
    for i in sides:
        p=(i*.213,-.143,.137 if i<0 else .053)
        line('Prancing foot',(i*.197,0,.515),p,.059,reed)
        ball('Pointed shoe',p,(.175,.238,.065),saffron,8)
    ball('Pearl waistcoat',(0,.015,.874),(.654,.492,.681),bone,14)
    ball('Gorget',(0,.083,1.234),(.537,.482,.316),jade,12)
    for i in sides:
        ball('Wing',(i*.549,-.041,.835),(.287,.392,.436),slate,10,(0,i*.443,0))
        for k in range(3):
            ball('Wing tip',(i*(.681+k*.135),-.199,.676+k*.136),(.186,.134,.105),cream,8,(0,-i*.44,0))
    braid('Sash',[(-.536,-.342,1.161),(-.272,-.49,1.019),(.115,-.533,.78),(.475,-.366,.574)],.102,cherry)
    floret((-.285,-.54,1.043),.149,plum)
    ball('Plume',(0,-.03,1.604),(.535,.44,.455),cream,14)
    for i in sides:
        eye((i*.219,-.364,1.674),.164,blue)
    for j in range(-1,2):
        line('Usher crest',(j*.096,.033,1.875),(j*.261,.062,2.178-.097*abs(j)),.064,teal,6,.033)
        ball('Plume jewel',(j*.261,.062,2.178-.097*abs(j)),.079,coral if j else gold,7)
    line('Beak',(0,-.383,1.588),(.035,-.647,1.447),.141,saffron,9,.01)


def domes():
    """A riverside skyline seen between the two tent edges."""
    horizon(['f9ad76','e28370','ffa46a','ffd288','eb8796','805b98','33294a'])
    frame('rooftops',(0,0,-.731))
    far=col('Sunset hills','ac5a72',0,.24)
    wall=col('Distant brick','bf7160',0,.13)
    roof=col('Distant domes','794469',.16,.14)
    for x in [-16,-11,-6,-2,2,7,12,17]:
        ball('Hill',(x,16,-2.224),(5.13,1.33,ran(1.82,3.01)),far,11)
    barrel('Sun',(-5.32,17,-.247),1.053,.164,fire,F,36)
    for i in range(-16,17):
        x=i*.93
        y=12+ran(-.61,.87)
        z=ran(.503,1.651)
        if i%5==2: z+=.45
        r=ran(.35,.651)
        block('Palace',(x,y,z-1.549),(r*2,1.34,3.09),wall)
        for j in sides:
            block('Balcony window',(x+j*r*.392,y-.688,z-.35),(.114,.073,.274),pick((roof,gold)))
        if i%3:
            loom('Onion dome',(x,y,z),[(0,r*.69),(.33*r,r),(.7*r,.87*r),(1.33*r,.041)],roof,9)
            line('Finial',(x,y,z+r),(x,y,z+1.72*r),.03,reed,5,.005)
        else:
            barrel('Tower',(x,y,z),r*.5,r*1.25,rose,n=8)
            barrel('Capsule',(x,y,z+r*.869),r*.59,r*.73,roof,n=8,end=.015)
    for i in range(19):
        x=ran(-14,14)
        z=ran(-.515,2.716)
        ball('Cloud',(x,18.3,z),(ran(.45,1.7),.117,ran(.018,.061)),col('High haze','f5ae96',0,.51),7)
    frame('silk_canal')
    block('Canal',(0,8.91,-.34),(35,6.01,.35),jade)
    for _ in range(68):
        block('Glint on water',(ran(-13,13),ran(6.02,11.8),-.159),(ran(.157,.756),.044,.008),pick((sky,celadon,reed)))
    for s in sides:
        x=s*6.884
        block('Opposite bank',(x,6.57,.071),(10.121,1.091,.479),wood)
        for i in range(13):
            a=s*(2.11+i*.822)
            block('Battlement',(a,6.29,.54),(.498,.49,.695),pick((wood,cedar,red)))
            kite('Gold badge',(a,6.021,.567),.123,.154,gold)
        for j in range(3):
            a=s*(3.7+j*3.26)
            h=ran(2.02,2.66)
            barrel('Lacquer tower',(a,8.74,h*.426),.576,h,cherry,n=10)
            for z,r,m in [(h*.674,.656,brass),(h*.71,.703,gold),(h,.694,gold)]:
                barrel('Sill',(a,8.74,z),r,.087,m,n=10)
            for i in range(-2,3):
                A=i*pi/5
                line('Flute',(a+.577*sin(A),8.74-.577*cos(A),h*.776),
                     (a+.577*sin(A),8.74-.577*cos(A),h*.952),.08,fire,6)
            loom('Curved turret',(a,8.74,h),[(0,.842),(.24,.545),(.651,.121),(.871,.036)],teal,12)


def rope(a,b,dip,count):
    a,b=V(a),V(b)
    def pos(t): return a.lerp(b,t)-Z*4*dip*t*(1-t)
    braid('Lamp string',[pos(i/12) for i in range(13)],.022,brass)
    for i in range(count):
        p=pos((i+.5)/count)
        line('Lamp tether',p,p-Z*.184,.016,gold,4)
        pendant(p-Z*.329,.603,fire if i%3 else aqua)


def silk_roof(s):
    """Striped tent with a scalloped pelmet and stitched face seams."""
    used.add('spec007:PROP-barons-double-awning')
    frame('west_silk' if s<0 else 'east_silk',(-.68,4.05,3.84),
          replaceWith='spec007:PROP-barons-double-awning')
    def fabric(u,v):
        return V((s*(.61+2.446*u),1.151-2.259*v,.947-.628*v-.212*u-.133*sin(v*pi)+.046*cos(6*u*tau)))
    for k in range(6):
        m=(coral if s<0 else violet) if k%2==0 else bone
        pts=[fabric((k+i/4)/6,j/5) for j in range(6) for i in range(5)]
        mesh('Striped canopy',pts,panels(5,6,False),m,smooth=True)
        a=fabric(k/6,1)
        b=fabric((k+1)/6,1)
        hem=[a.lerp(b,j/6)-Z*(.126+.114*sin(pi*j/6)) for j in range(7)]
        mesh('Scallop',[a,b]+hem[::-1],[tuple(range(9))],m)
        braid('Woven edge',hem,.021,gold)
        braid('Seam',[fabric(k/6,j/5) for j in range(6)],.015,glint)
        nail(hem[3],.041,glint)
    mesh('Roof backing',[fabric(0,0),fabric(.99,0),fabric(.99,0)+Z*.324,
         fabric(.01,0)+Z*.21],[(0,1,2,3)],cherry if s<0 else plum)
    frame('west_draw' if s<0 else 'east_draw',(-.68+s*.923,3.65,4.248),
          cue='joined',value='true',effect='across',by=-s*.603)
    block('Sliding dovetail',(0,0,0),(.657,2.159,.26),red if s<0 else plum,.054,(-.21,0,0))
    block('Joining clasp',(0,-1.023,-.226),(.63,.118,.504),gold,.033)
    kite('Gilt clasp',(0,-1.144,-.224),.235,.238,cherry if s<0 else blue)
    star((0,-1.207,-.204),.151,glint,6)


def bazaar():
    marks((-4.94,-1.68),{
        'baron': (-1.415,-1.52,568,511,-.784,2.378,2.389,5.75,5.385),
        'phoenix': (3.53,-1.4,838,511,4.382,3.17,2.132,3.56,4.113),
        'porter': (-5.391,-1.24,317,511,-5.458,2.633,2.077,2.445,2.657),
        'kite': (-8.254,-1.17,116,511,-8.14,4.128,2.63,2.276,3.08),
        'sand': (7.702,-1.31,1080,511,8.04,1.707,1.266,2.38,1.79),
    },mounts)
    nearby('keepalive-thimble',(-6.72,.389,.897),.909,.895)
    domes()
    floor()
    borderposts()
    frame('grand_pavilion')
    block('Market terrace',(0,3.57,-.18),(27,5.42,.32),char)
    for i in sides:
        column((-.68+i*3.061,4.72,0),1.39,4.981,plum if i>0 else red)
        line('Rear beam',(-.68+i*3.12,4.84,4.55),(-.68+i*.621,4.84,4.694),.086,gold)
        line('Tether',(-.68+i*.671,3.02,4.479),(-.68+i*3.082,4.78,5.11),.025,glint)
        # The outskirts form a pair of market alleys outside the booth.
        x=i*9.97
        column((x,4.654,0),1.5,5.795,teal)
        rope((i*3.622,6.154,4.69),(i*10.31,6.03,5.5),1.007,8)
        for j in range(6):
            a=i*(9.473+j*.837)
            p=(a,4.252,4.031)
            block('Alley sunshade',p,(.86,2.72,.16),plum if j%2 else cherry,.02,(.36,0,0))
            for k in range(4):
                block('Gold seam',(a,3.234+k*.422,3.737+k*.157),(.86,.074,.016),gold,.004,(.36,0,0))
            block('Alley counter',(a,2.53,.469),(.855,1.16,.917),wood)
            for n in range(4):
                ball('Market fruit',(a+ran(-.31,.31),2.55+ran(-.42,.42),1.083),.197,pick((saffron,sprout,red)),7)
    frame('caravan_stalls')
    for i in sides:
        for j in range(3):
            x=i*(9.531+1.651*j)
            # A hemmed curtain hangs in front of the gold mounting plate.
            m=cherry if not j%2 else plum
            for k in range(5):
                u=x+(k-2)*.159
                a=V((u,2.3,3.244))
                b=V((u,3.922,4.009))
                c=V((u,5.457,4.706))
                mesh('Side awning',[q+X*d for q in [a,b-Z*.14,c] for d in [-.084,.084]],
                     panels(2,3,False),m if k%2 else bone)
                block('Woven valance',(u,2.297,3.089),(.16,.125,.336),m if k%2 else reed)
                kite('Braid',(u,2.201,2.946),.083,.126,gold)
            block('Shutter',(x,2.489,2.008),(.807,.087,1.768),plum)
            for k in range(5):
                block('Slat',(x+(k-2)*.163,2.417,2.017),(.035,.074,1.679),brass)
            for k in range(2):
                a=x+(k-.49)*.37
                line('Tassel',(a,2.278,2.944),(a,2.278,2.551),.014,gold)
                pendant((a,2.213,2.197-.267*(k%2)),.928,fire if k==0 else aqua)
            for k in range(3):
                a=x+(k-1)*.368
                h=ran(.159,.347)
                barrel('Spice tin',(a,1.648,1.161),.21,.341,brass,n=8)
                barrel('Porcelain band',(a,1.648,1.181),.215,.139,teal if k%2 else red,n=8)
                barrel('Spice heap',(a,1.648,1.339+h/2),.211,h,pick([saffron,sprout,silk]),n=9,end=.015)
            block('Silk counter',(x,1.705,.513),(1.355,.871,1.019),cherry,.026)
            for k in range(7):
                a=x+(k-3)*.184
                block('Counter stripe',(a,1.261,.467),(.139,.052,.881),m if k%2 else reed)
            for z in [.081,.941]:
                block('Seam',(x,1.215,z),(1.413,.045,.067),gold)
            floret((x,1.124,.543),.279,teal)
        for j in range(2):
            # Two silhouettes at different heights keep the full court visible.
            x=i*(7.105+1.93*j)
            y=6.84-.92*j
            h=2.389+1.117*j
            line('Date palm',(x, y,.054),(x+i*.316,y,h),.128,wood,7,.097)
            for k in range(9):
                a=tau*k/9
                p=V((x+i*.316,y,h))
                end=X*(1.143*cos(a))+Y*(.875*sin(a))
                braid('Palm leaf',[p,p+end*.489+Z*.337,p+end*.812+Z*.216,p+end-Z*.154],
                      [.036,.171,.117,.009],sprout if k%3 else leaves)
        for j in range(2):
            x=i*(1.392+j*1.705)
            for z in [.761,1.036,1.322,1.631]:
                block('Sluice tile',(x,6.893,z),(1.511,.345,.246),char if z<1 else wood)
        light('Spices',(i*9.71,.821,1.72),.41)
    for i in sides:
        silk_roof(i)
        frame('ropes_between_stalls_'+str(i))
        for j in range(2):
            x=i*(9.56+1.641*j)
            for k in range(4):
                a=x-.313+k*.205
                p=V((a,2.018,3.991))
                b=p+Y*1.384+Z*.451
                mesh('Brocade fold',[p-X*.11,p+X*.11,b+X*.11,b-X*.11],[(0,1,2,3)],red if k%2 else bone)
                block('Stall fringe',p-Z*.158,(.212,.042,.322),plum if k%2 else red)
                kite('Stall fringe tip',p-Z*.32,.105,.152,gold)
    furniture(('PROP-barons-double-awning','MODEL-porter-the-pigeon','PROP-keepalive-thimble'))
    frame('stair_extension')
    for z,m in [(.175,red),(.386,gold),(.426,cherry)]:
        block('Bottom tread',(-6.72,.544,z),(.968,.845,.35 if z<.3 else .048),m,.019)
    frame('leaf_runners')
    for s in sides:
        for i in range(4):
            braid('Inlaid rope',[(s*8.83,.47,.011),(s*8.13,-.62,.011),(s*5.36,-.81-i*.125,.011),
                 (s*(2.48+i*.274),-1.06-i*.131,.011),(s*1.34,-2.566,.011)],.019,reed if i%2 else gold)
        for j in range(3):
            x=s*(9.18+j*.378)
            k=ran(.49,1.18)
            loom('Painted amphora',(x,-2.617+j*.286,0),[(0,.16),(.37*k,.272),(.677*k,.121),
                 (.78*k,.195),(.836*k,.201)],pick((jade,cherry,plum)),10)
            barrel('Lip',(x,-2.617+j*.286,.84*k),.193,.049,gold,n=12)
            for n in range(7):
                a=(n-3)*.224
                p=V((x,-2.617+j*.286,.8*k))
                braid('Palm frond',[p,p+V((a*.38,.062,.445)),p+V((a,.079,.607-a*a))],
                      [.018,.091,.003],sprout if n%2 else leaves)
    frame('gate_of_the_phoenix')
    for i in sides:
        column((4.48+i*1.87,5.48,0),.774,3.12,teal)
        light('Market lantern',(4.48+i*1.547,3.51,2.97),.65)
        pendant((4.48+i*1.747,5.24,2.797),.932)
    for r,t,m in [(1.89,.18,teal),(2.06,.04,glint),(1.73,.066,gold)]:
        arc('Toll arch',(4.48,5.59,2.787),r,t,m,0,pi,X,Z,25)
    for i in range(15):
        a=i*pi/14
        kite('Mosaic',(4.48+1.91*cos(a),5.41,2.787+1.9*sin(a)),.099,.134,glint)
    baron()
    porter()
    phoenix()

    fitting('PROP-greeting-stair')
    for j in range(3):
        h=(j+1)*.88/3
        d=2.428-j*.61
        block('Step',(0,j*.305,h-.147),(2.553,d,.291),cherry,.039)
        block('Riser braid',(0,j*.61-1.21,h-.065),(2.57,.045,.061),gold)
        for i in sides:
            block('Carpet edge',(i*.875,j*.305,h),(.067,d,.014),reed)
    fitting('PROP-multihop-kite')
    braid('Measured tether',[(0,0,0),(-.206,-.11,.48),(.241,-.13,1.11),(-.167,0,1.459)],.034,gold)
    for j in range(3):
        ball('Tether knot',(-.15+j*.147,-.12,.502+j*.31),.079,paper,7)
    p=V((0,0,2.041))
    rim=[p-X*1.041,p-U*1.01,p+X*1.041,p+U*1.057]
    for i in range(4):
        mesh('Kite panels',[p+F*.243,rim[i],rim[(i+1)%4]],[(0,1,2)],[red,coral,violet,plum][i])
        line('Bamboo',rim[i],rim[(i+1)%4],.041,glint)
    floret(p+F*.268,.374,blue)
    for s in sides:
        braid('Flying pennant',[p+X*s*.989,p+X*s*.864-U*.538,p+X*s*.713-U*.673,p+X*s*.879-U*.928],
            [.031,.082,.061,.008],saffron)
    fitting('PROP-path-turban')
    barrel('Head rest',(0,0,.554),.188,1.082,brass,n=10)
    for j in range(5):
        m=(plum,coral,red,reed,plum)[j]
        ball('Wound silk',(0,0,.496+j*.183),(.734-.024*j,.523,.257),m,11,(0,.192*(-1)**j,0))
    floret((-.198,-.492,.94),.22,teal)
    fitting('PROP-embassy-nameplates')
    for i,c in enumerate('AB'):
        x=(i-.5)*1.312
        barrel('Stand',(x,0,.242),.072,.483,gold,n=9)
        q=panel((x,-.071,.561),1.126,.692,plum if i else cherry)
        glyph(q,c,.454)
        for s in sides: kite('Enamel',(q+X*s*.399),.065,.126,gold)
    fitting('PROP-next-hop-gangplank')
    for n in range(8):
        block('Drawbridge',(.0,.184*(n-3.5),.147),(2.366,.173,.22),wood if n%2 else cedar,.014)
    for i in sides:
        for s in sides: column((i*1.128,s*.643,.156),.53,1.01)
        braid('Rail',[(i*1.128,-.642,1.07),(i*1.128,0,.851),(i*1.128,.642,1.07)],.04,glint)
    fitting('PROP-rejection-clapper')
    for s in sides:
        column((s*1.015,0,0),.794,2.389,cherry)
    block('Lintel',(0,0,2.381),(2.423,.476,.219),char,.051)
    block('Eave',(0,0,2.507),(2.406,.511,.088),gold,.021)
    loom('Rejection bell',(0,.044,1.641),[(0,.853),(.183,.661),(.533,.543),(.7,.387),(.736,.092)],brass,18,.598)
    oval('Bell lip',(0,.044,1.692),.875,.574,.093,glint)
    ball('Bell tongue',(0,-.011,1.456),.192,gold,11)
    frame('market_grille',(.82,4.993,1.719),cue='open',value='true',effect='retire')
    for j in range(-4,5):
        x=j*.329
        line('Lattice',(x,0,-.929),(x,0,1.732),.035,gold,6)
        kite('Point',(x,-.066,1.648),.097,.172,reed)
    for z in (-.791,1.377):
        block('Bolt',(0,0,z),(2.69,.126,.118),brass)
    frame('clapper_arm',(.82,1.66,2.511),cue='reset',value='true',effect='turn',by=.549)
    line('Striker',(0,0,0),(0,-.11,-.795),.054,char)
    ball('Striker knob',(0,-.155,-.799),.157,coral,10)
    frame('market_open_packet',(.82,1.103,1.327),cue='reset',value='true',effect='raise',by=.536)
    block('Brass channel',(0,0,0),(2.213,.183,.811),gold,.066,face)
    glyph(panel((0,-.154,.036),1.97,.63,teal),'OPEN',.444)
    frame('bad_peer_observed',(.82,.873,.915),cue='reset',value='true',effect='reveal')
    glyph(panel(zero,1.89,.798,cherry),'2/2',.564,white)
    frame('market_seal',(.82,1.06,1.296),cue='joined',value='true',effect='reveal')
    envelope((0,-.345,.143),2.258,jade)
    q=panel((0,-.608,-.078),1.971,.411,teal)
    glyph(q,'UPDATE',.292,cream)
    frame('exchange',(.82,.993,.78),cue='open',value='true',effect='reveal')
    for i in sides:
        braid('Paper wings',[(i*.271,-.125,.212),(i*.819,-.224,.197),(i*1.368,-.103,.453),
              (i*1.696,.051,.942)],[.086,.182,.114,.006],aqua)
    floret((0,-.338,.125),.254,teal)
    fitting('PROP-session-astrolabe')
    column((0,0,0),.7,.759)
    p=V((0,-.018,1.023))
    barrel('Clock face',p,.851,.11,teal,F,23)
    for r in [.847,.617,.373]:
        arc('Inscribed path',p+F*.096,r,.043,gold,u=X,v=U,n=23)
    for i in range(6):
        a=i*tau/6
        nail(p+F*.13+.692*(X*cos(a)+U*sin(a)),.089,cream)
    line('Hand',p+F*.148,p+F*.148+X*.305+U*.635,.053,coral,6,.026)
    floret(p+F*.176,.171,cherry)
    fitting('PROP-inherited-compass-stand')
    column((0,0,0),.821,.984)
    p=V((0,0,1.001))
    barrel('Dial',p,.706,.174,cream,F,20)
    arc('Needle ring',p+F*.135,.698,.063,gold,u=X,v=U,n=23)
    kite('Needle',p+F*.14,.112,.62,red,.861*X-.509*U,.509*X+.861*U)
    floret(p+F*.161,.126)
    fitting('PROP-keepalive-thimble')
    loom('Inverted thimble',zero,[(0,.327),(.061,.352),(.12,.303),(.692,.241),(.763,.102),(.77,.004)],gold,19)
    for j in range(19):
        a=tau*j/19
        ball('Chased dent',(.296*sin(a),-.296*cos(a),.253),.035,teal,6)
    barrel('Chase',(0,0,.512),.272,.053,plum,n=16)
    fitting('PROP-treaty-sand-bowls')
    for i in sides:
        x=i*.613
        barrel('Pedestal',(x,0,.296),.206,.592,brass,n=10,end=.121)
        loom('Bowl',(x,0,.49),[(0,.2),(.215,.407),(.445,.548),(.519,.558)],cherry if i==-1 else blue,15)
        barrel('Rim',(x,0,1.006),.586,.078,gold,n=15)
        barrel('Sand',(x,0,1.279),.534,.48,reed if i==-1 else bone,n=15,end=.022)
    q=panel((-.011,-.457,.568),1.089,.511,plum)
    glyph(q-X*.231,'2',.358)
    glyph(q+X*.207-U*.045,'s',.364)
    fitting('PROP-phoenix-reset-brazier')
    loom('Oven',zero,[(0,.483),(.27,.452),(.674,.694)],teal,14,.784)
    oval('Rim',(0,0,.647),.74,.517,.079,gold)
    for j in range(-1,2):
        block('Slit',(j*.211,-.431,.374),(.097,.061,.282),gold,.026)
    frame('return_embers',(4.98,1.44,1.031),cue='reset',value='true',effect='reveal')
    for i in range(7):
        a=tau*i/7
        line('Flame',(.31*sin(a),.16*cos(a),.033),(.41*sin(a),.251*cos(a),.402+.189*(i%3)),.146,
             fire if i%2 else coral,7,.006)
    for x in [-8.11,-2.4,.82,4.48,8.05]:
        light('Lantern glow',(x,.285,2.39),.76)


if name=='W13':
    bazaar()
    assert used==set(mounts),set(mounts)-used
    save()


def sector(p,inner,outer,ydepth,start,end,bottom,top,m,n=12):
    """Swept annular step. Radial cuts and tread edges stay editable."""
    def point(a,r,z): return V(p)+V((r*cos(a),ydepth*r*sin(a),z))
    pts=[]
    for i in range(n+1):
        a=start+(end-start)*i/n
        for r,z in [(inner,bottom),(inner,top),(outer,top),(outer,bottom)]: pts.append(point(a,r,z))
    faces=panels(4,n+1)+[(0,1,2,3),tuple(range(4*n+3,4*n-1,-1))]
    return mesh('Swept step',pts,faces,m)


def banner(p,w,h,m,gem,emblem=0):
    """Pleated silk, sawtail hem and four-point embroidery."""
    p=V(p)
    line('Pennant pole',p-X*.58*w,p+X*.58*w,.045,gold)
    def point(t,z):
        return p+X*(t*w)+Y*(.077*cos(t*6*pi)-.019*sin(z*pi))-Z*(h*z-.777*abs(t)*z**3)
    for i in range(6):
        t=(i-3)/6
        pts=[point(t+k/18,j/5) for j in range(6) for k in range(4)]
        mesh('Pleated silk',pts,panels(4,6,False),m,smooth=True)
    for s in sides:
        ball('End stop',p+X*.587*w,.084,glint,7)
        braid('Selvedge',[point(s*.459,j/8)-Y*.021 for j in range(9)],.023,gold)
        braid('Hem',[point(s*j/12,.94)-Y*.026 for j in range(7)],.018,gold)
    q=p-Z*h*.63-Y*.125
    if emblem%3==0:
        kite('Escutcheon',q,.307*w,.439*w,glint)
        kite('Escutcheon',q+F*.018,.244*w,.361*w,gem)
        star(q+F*.042,.207*w,cream,6)
    elif emblem%3==1:
        star(q,.349*w,glint,9)
        star(q+F*.037,.23*w,gem,9)
    else:
        arc('Crescent',q,.219*w,.056*w,gold,.41*pi,1.94*pi,X,U,14)
        star(q+X*.119*w+U*.081*w,.149*w,gem,5)
    for i in range(2):
        kite('Lozenge',p-Z*(.272+i*.115)*h-Y*.112,.093*w,.143*w,rose if i else gold)


def parliament_hall():
    """Deep plum horseshoe with a backlit rose window, successively lower standards
    and paired public galleries. The heraldic wheel follows the world, not the UI.
    """
    frame('apse')
    block('Violet plaster',(0,11.34,1),(46,.48,21),shade)
    block('Boardwalk',(0,7.7,.128),(44,5.06,.332),plum)
    glass=col('Amethyst glass','954678',0,.25)
    giltglass=col('Evening gold','fb9160',0,.44)
    frame('rose_window')
    p=V((0,8.872,1.361))
    barrel('Violet glass',p,3.37,.22,blue,F,44)
    for j in range(20):
        a=j*tau/20
        v=X*cos(a)+U*sin(a)
        u=X*sin(a)-U*cos(a)
        q=p+v*1.939+F*.141
        kite('Cartouche',q,.433,1.186,giltglass if j%2 else glass,u,v)
        kite('Eye of glass',q+F*.024,.252,.721,paper if j%2 else orchid,u,v)
        star(p+F*.148+v*2.909,.141,glint,5)
        line('Gilt rib',p+F*.141+v*.68,p+F*.141+v*3.149,.029,gold,5)
    for r,m in [(3.41,gold),(3.283,brass),(3.202,gold),(2.638,glint),(1.439,gold)]:
        arc('Oculus',p+F*.168,r,.052,m,u=X,v=U,n=52)
    floret(p+F*.231,1.164,red)
    frame('upper_galleries')
    for side in sides:
        for j in range(6):
            x=side*(3.73+1.914*j)
            h=3.842+.257*j
            y=8.339-.25*j
            block('Window frame',(x,y+.063,2.31),(1.883,.374,5.261),char)
            block('Transom',(x,y-.141,2.88),(1.615,.171,4.056),glass)
            for z in [h-2.32,h-1,h+.049]:
                block('Lintel',(x,y-.214,z),(1.611,.084,.045),gold)
            for k in [-1,0,1]:
                a=x+k*.406
                block('Mullion',(a,y-.221,2.512),(.042,.114,4.32),brass)
            arc('Arch',(x,y-.318,h-.883),.889,.131,brass,0,pi,X,Z,15)
            column((x+.923*side,y-.391,0),1.42,6.632,teal)
            banner((x,y-.626,h),1.124,2.929 if j%2 else 3.139,
                   [red,plum,teal][(j+(side<0))%3],jade if j%2 else coral,j)
            for k in range(3):
                z=k*.52+.263
                block('Gallery',(x,y-2.283+.64*k,z),(1.914,.681,.531),cherry)
                block('Bullnose',(x,y-2.614+.64*k,z+.196),(1.927,.071,.058),gold)
                for n in sides:
                    block('Seat',(x+.393*n,y-2.155+.64*k,z+.469),(.677,.456,.444),plum,.029)
                    kite('Seat seal',(x+.393*n,y-2.423+.64*k,z+.502),.091,.126,reed)
    frame('public_gallery')
    # Timber rails, suspended lamps and folded papers follow the arc between the columns.
    for s in sides:
        for j in range(5):
            x=s*(3.911+j*1.911)
            y=6.432-j*.25
            z=1.998+j*.257
            line('Gallery rail',(x-.956,y,z),(x+.956,y,z),.052,gold)
            for i in [-1,0,1]:
                a=x+.557*i
                line('Post',(a,y,z-.61),(a,y,z),.041,brass)
                nail((a,y,z+.048),.059,glint)
            for i in sides:
                a=x+.273*i
                block('Agenda',(a,y-.08,z-.217),(.315,.067,.381),rose,.015,face)
                for k in range(3):
                    block('Agenda line',at((a,y-.08,z-.217),0,.078-k*.058,.048),(.203,.021,.016),plum,0,face)
            pendant((x-.803*s,y+.252,z+1.391),.748)
            line('Chain',(x-.803*s,y+.252,z+1.641),(x-.803*s,y+.252,z+3.289),.018,gold)
    frame('balustrade')
    for i in sides:
        for j in range(3):
            x=(10.37+1.912*j)*i
            column((x,.091,0),2.273,8.58,shade)
            for z in [.34,1.624,3.334,5.123,6.624]:
                barrel('Pillar ring',(x,.091,z),.399,.146,gold,n=14)
                kite('Ruby',(x,-.342,z),.131,.219,red)
            banner((x,1.731,7.051),1.595,4.583,red if j%2 else plum,sky,j+1)
            line('Chandelier cable',(x-i*.732,-.098,7.823),(x-i*.732,-.098,4.476),.022,brass)
            pendant((x-i*.732,-.098,4.064),1.561)
            block('Bench',(x,-1.077,.459),(1.853,1,.917),char,.05)
            block('Bench rail',(x,-1.05,.982),(1.883,1.121,.132),gold,.038)
            block('Chintz',(x,-1.051,1.116),(1.88,1.105,.211),cherry,.07)
            for k in [-1,0,1]:
                floret((x+k*.552,-1.566,.447),.17,plum)
            for k in range(4):
                # Leather volumes left at the rail.
                block('Legal folio',(x-.252,-1.137,1.292+.152*k),(.733,.713,.146),
                      [jade,blue,wood,cherry][k],.019,(0,0,.065*(-1)**k))
                block('Back strap',(x-.283,-1.516,1.292+.152*k),(.411,.034,.049),gold)
            column((x+.393,-1.254,1.202),.621,.834,wood)
            pendant((x+.393,-1.254,2.404),1.09)
            for k in range(2):
                line('Quill',(x+.155,-1.557,1.36),(x+.037+k*.201,-1.637,2.254),.061,bone,6,.01)
    marble=[col('Plum marble '+str(i),c) for i,c in enumerate(
        ['442540','422341','522942','5a324c','634059','602e48','4a2948'])]
    floor(cherry,marble)
    frame('horseshoe')
    for j in range(3):
        r=5.41+j*1.482
        pos=(0,2.291,.013)
        sector(pos,r,r+.066,.574,pi+.151,2*pi-.151,-.02,.01,gold,42)
    for i in range(23):
        a=pi+pi*(i+1)/24
        x=7.555*cos(a)
        y=2.291+7.555*.574*sin(a)
        line('Fan joint',(5.41*cos(a),2.291+5.41*.574*sin(a),.02),
             (8.369*cos(a),2.291+8.369*.574*sin(a),.02),.015,brass,5)
        kite('Marquetry',(x,y,.026),.092,.096,glint,X,Y)
    for i in range(3):
        radius=1.437-.158*i
        sector((0,-1.321,.019),.02,radius,.699,0,tau,.003*i,.003*i+.003,
               [gold,cherry,plum][i],32)
    for i in range(8):
        a=i*pi/4
        p=V((0,-1.321,.033))
        kite('Court star',p+V((.636*cos(a),.436*sin(a),.001)),.146,.472,
             reed if i%2 else glint,-X*sin(a)+Y*cos(a)*.691,X*cos(a)+Y*sin(a)*.691)


def mantis():
    fitting('MODEL-lord-local-preference')
    # Triangular face, violet eyes, a long segmented thorax, and folded raptorial arms.
    for i in sides:
        for j in [0,1]:
            a=V((i*(.427+.312*j),.041+.184*j,.921))
            b=V((i*(.626+.391*j),-.069+.16*j,.051))
            braid('Legs',[(i*.082,0,.602),a,b],[.101,.08,.041],plum if j else violet)
            ball('Spat',b-X*i*.084,(.209,.124,.073),shade,8)
        ball('Wing',(i*.392,.281,1.108),(.367,.308,.881),violet,11,(0,-i*.245,0))
    ball('Abdomen',(0,.123,.769),(.411,.353,.663),plum,14)
    ball('Thorax',(0,0,1.614),(.342,.305,.792),violet,14)
    for n in range(5):
        barrel('Placket',(0,-.222,1.233+n*.179),.069,.149,gold,F,8)
    for i in sides:
        q=V((i*.988,-.147,1.652))
        line('Shoulder',(i*.172,0,1.899),q,.159,violet,9,.113)
        ball('Joint',q,.175,gold,10)
        braid('Folded forearm',[q,(i*.735,-.277,1.348),(i*.461,-.434,1.258),(i*.267,-.553,1.618)],
              [.141,.212,.132,.049],orchid)
        for j in range(3):
            line('Comb',(i*(.531+j*.071),-.493,1.386+j*.066),
                 (i*(.412+j*.076),-.565,1.523+j*.065),.041,bone,5,.004)
        line('Finger',(i*.284,-.551,1.617),(i*.374,-.451,1.898),.053,plum,7,.02)
        ball('Collar',(i*.235,-.237,1.993),(.312,.145,.161),cream,10,(0,-i*.39,0))
    floret((0,-.433,1.886),.17,cherry)
    loom('Mantis head',(0,-.071,2.055),[(0,.086),(.124,.349),(.53,.754),(.737,.585),(.798,.122)],violet,16,.746)
    for i in sides:
        eye((i*.512,-.337,2.58),.269,indigo)
        braid('Eye lashes',[(i*.519,-.373,2.833),(i*.743,-.288,2.827),(i*.886,-.252,2.92)],
              [.068,.044,.006],shade)
        braid('Antenna',[(i*.18,.012,2.777),(i*.269,0,3.109),(i*.497,-.044,3.239),
              (i*.761,-.042,3.138)],[.037,.028,.02,.013],gold)
        nail((i*.754,-.051,3.138),.078,fire)
    braid('Smile',[(-.192,-.395,2.367),(-.081,-.411,2.32),(.102,-.416,2.329),(.185,-.4,2.358)],.026,cream)
    block('Barrister cap',(0,.017,2.879),(.698,.509,.125),shade,.048,(0,.037,.142))
    floret((0,-.269,2.912),.123,plum)


def crab(p,k,m):
    p=V(p)
    def pt(x,y,z): return p+V((x,y,z))*k
    ball('Shell',pt(0,0,.306),(.391*k,.304*k,.247*k),m,10)
    for i in sides:
        for j in range(2):
            braid('Feet',[pt(i*.192,j*.231-.123,.253),pt(i*(.373+.07*j),0,.197),
                  pt(i*(.456+.069*j),-.049,.023)],.044*k,red)
        eye(pt(i*.151,-.167,.508),.11*k)
        z=.612+.133*i
        braid('Claw arm',[pt(i*.299,0,.248),pt(i*.573,0,.315),pt(i*.632,-.08,z)],
              [.061*k,.092*k,.065*k],m)
        ball('Fiddler claw',pt(i*.629,-.092,z),(.149*k,.179*k,.158*k),m,8)
        for j in sides:
            line('Pincer',pt(i*.636+j*.096,-.109,z+.037),pt(i*.637+j*.089,-.096,z+.234),
                 .087*k,m,6,.014)
    braid('Smile',[pt(-.132,-.293,.324),pt(0,-.298,.274),pt(.114,-.292,.322)],.018*k,shade)


def porcupine():
    frame('preston',(-5.45,3.493,.512))
    for i in range(15):
        a=pi*(i/14)
        p=X*cos(a)+Z*sin(a)
        q=V((0,.117,.959))
        line('Quill',q+p*.31,q+p*(1.306 if i%2 or i in (0,14) else 1.547),.125,
             shade if i%2 else cedar,6,.012)
        line('Quill tip',q+p*1.072,q+p*(1.364 if i%2 or i in (0,14) else 1.636),
             .068,cream if i%2 else bone,6,.008)
    ball('Silk sash',(0,-.062,.633),(.751,.552,.674),red,11)
    ball('Forehead',(0,-.139,1.327),(.646,.573,.658),bronze,13)
    for i in sides:
        ball('Ear',(i*.539,-.14,1.629),.179,rose,9)
        eye((i*.273,-.538,1.533),.174,plum)
        ball('Cheeks',(i*.139,-.589,1.212),(.233,.277,.193),bone,10)
    ball('Nose',(0,-.849,1.286),.144,shade,10)
    floret((0,-.645,.783),.163,teal)


def parliament():
    marks((-4.387,-1.531),{
        'lord':(-1.094,-1.407,633,511,.04,2.711,1.935,3.41,4.951),
        'stair':(-3.091,-1.173,415,511,-3.08,3.39,1.985,2.381,3.043),
        'phoenix':(4.16,-1.38,868,511,4.56,4.657,2.643,3.507,2.703),
        'preston':(-5.559,-1.479,235,511,-5.403,2.415,1.578,1.97,2.87),
        'mirror':(8.224,-1.135,1080,511,7.89,2.923,1.822,2.64,2.911),
        'crabs':(-8.319,-1.272,66,511,-8.09,2.31,1.45,2.60,2.362),
    },mounts)
    # Bracket the ballot so the paper, letter and lower seal remain visible.
    scene.objects['W14_photon_lord'].location.x=1.126
    nearby('origin-charter-stencil',(4.48,1.587,1.211),2.18,1.591)
    parliament_hall()
    furniture(('PROP-treaty-sash',))
    frame('porcupine_perch')
    oval('Roller gallery',(-5.451,3.529,.256),1.161,.976,.512,wood)
    oval('Apron',(-5.451,3.529,.443),1.186,.985,.051,gold)
    mantis()
    phoenix()
    porcupine()
    fitting('PROP-parliament-lectern')
    for j in range(3):
        r=1.498-.134*j
        oval('Lectern',(0,0,.19+.384*j),r,r*.544,.371,cherry,26)
        oval('Bronze moulding',(0,0,.324+.384*j),r+.041,r*.547,.079,gold,26)
        for side in sides:
            x=side*r*.873
            z=.174+j*.416
            line('Speaking tube',(x,-.124,z),(x*1.031,-.423,z+.092),.082,brass,10,.166)
            barrel('Speaking horn',(x*1.031,-.433,z+.092),.118,.038,shade,F,10)
    block('Accounts',(0,0,1.279),(1.835,1.098,.223),char,.051)
    block('Clerk’s desk',(0,0,1.384),(2.853,1.151,.106),cedar,.041)
    frame('offer_clip',(-.015,1.276,1.627),cue='vote',value='P',effect='across',by=.752)
    # A route is a ballot paper, not a packet received by an end host.
    block('Offer card',(0,0,0),(.745,.052,.277),paper,.014,face)
    for k in range(3):
        line('Written offer',at(zero,-.296,.069-k*.071,.048),at(zero,.097-k*.052,.069-k*.071,.048),.013,teal)
    barrel('Wax seal',at(zero,.217,0,.052),.099,.05,red,F,12)
    frame('ballot_window',(.04,1.118,.903))
    panel(zero,1.375,.734,teal)
    for side in sides: kite('Gilt cipher',V((.461*side,0,0))+F*.151,.077,.149,gold)
    frame('blank_ballot',(.04,.918,.982),cue='reported',value='true',effect='retire')
    envelope(zero,.818,red)
    for vote in ['P','Q']:
        frame('vote_'+vote,(.04,.918,.982),cue='vote',value=vote,effect='reveal')
        glyph(zero,vote,.496,cream)
    frame('certified',(.04,1.066,.481),cue='settled',value='true',effect='reveal')
    for side in sides:
        for k in range(2):
            kite('Sash ribbons',(side*(.253+k*.094),-.086,-.057),.114,.234,red if k else gold)
    floret((0,-.132,0),.251,red)
    fitting('PROP-treaty-sash',cue='vote',value='P',effect='retire')
    for side in sides:
        x=1.218*side
        barrel('Lanyard hook',(x,0,.385),.056,.769,brass,n=8)
        nail((x,0,.775),.096,glint)
    def lace(t): return V((t*1.22,-.178+.125*t*t,.283+.345*t*t))
    pts=[lace(k/10)+Z*z for k in range(-10,11) for z in [-.189,.189]]
    mesh('Sash',pts,panels(2,21,False),violet,smooth=True)
    for s in sides:
        braid('Gilt edge',[v-Y*.027+Z*.197*s for v in pts[::2]],.027,gold)
    for j in range(-4,5):
        kite('Embroidery',lace(j/5)-Y*.068,.099,.116,glint)
    # The loose ends fall outward on their own pivots in the rehearsal.
    for s in sides:
        frame('ribbon_end_'+str(s),(.04+1.225*s,1.65,2.392),cue='vote',value='P',effect='turn',by=-s*1.384)
        braid('Loose end',[(0,0,0),(-s*.098,-.125,-.213),(-s*.036,-.231,-.373),(s*.125,-.231,-.559)],
              [.095,.124,.131,.036],plum)
        nail((s*.125,-.231,-.559),.076,gold)
    fitting('PROP-tie-break-staircase')
    for j in range(13):
        theta=j*tau/13+pi*.34
        top=.181*(j+1)
        sector(zero,.154,1.091,.736,theta,theta+.661,top-.167,top,wood if j%2 else red,5)
        sector(zero,.17,1.109,.737,theta,theta+.675,top-.048,top,gold,5)
        q=V((1.07*cos(theta),.789*sin(theta),top))
        line('Rail post',q,q+Z*.312,.029,brass,5)
        nail(q+Z*.319,.049,glint)
    pts=[(1.07*cos(a),.789*sin(a),.5+.181*j*.25) for j in range(49) for a in [j*tau/52+pi*.34]]
    braid('Spiral handrail',pts,.064,gold)
    barrel('Ballot spindle',(0,0,1.317),.154,2.63,teal,n=12)
    pendant((0,0,2.781),1.158)
    fitting('PROP-crab-delegation-parasol')
    barrel('Parasol pole',(0,.206,1.114),.065,2.226,brass,n=9)
    for k in range(14):
        a=k*tau/14
        def pt(t,r,h): return V((r*cos(t),.474*r*sin(t),h))
        pts=[pt(a+j*tau/42,r,h-.075*sin(j*pi/3)) for r,h in [(.022,2.268),(.727,2.098),(1.321,1.658)]
             for j in range(4)]
        mesh('Parasol',pts,panels(4,3,False),plum if k%2 else violet,smooth=True)
        braid('Rib',[pts[0],pts[4],pts[8]],.021,gold)
        braid('Scalloped trim',pts[-4:],.029,gold)
        nail(pts[8]-Z*.047,.058,fire)
    nail((0,0,2.301),.123,glint)
    frame('confederates',origin('PROP-crab-delegation-parasol'))
    for i in sides: crab((i*.628,-.163,.062),.892,red if i<0 else coral)
    fitting('PROP-weight-purse')
    ball('Coin bag',(0,0,.424),(.385,.335,.397),violet,11)
    barrel('Clasp',(0,0,.748),.237,.114,gold,n=9)
    barrel('Frill',(0,0,.873),.184,.172,plum,n=9,end=.297)
    floret((0,-.291,.474),.22,cherry)
    fitting('PROP-prestons-quill-roller')
    for i in sides:
        column((i*.737,0,0),.573,.944)
    barrel('Roller',(0,0,.702),.379,1.523,brass,X,16)
    for j in range(-1,2):
        x=j*.422
        barrel('Type',(x,0,.702),.396,.336,cherry,X,15)
        line('Quill',(x,-.398,.674),(x+.092,-.411,1.012),.091,glint,6,.008)
        line('Handle',(x,.162,.915),(x+.096,.094,1.427),.068,teal,6,.034)
        nail((x+.096,.093,1.43),.071,glint)
    fitting('PROP-community-patch-book')
    for j in range(4):
        x=(j-1.5)*.308
        block('Accordion leaf',(x,0,.701),(.361,.098,1.164),bone,.017,(0,0,(-1)**j*.445))
        for k in range(3):
            kite('Embroidered community',(x,-.155,.349+.342*k),.124,.146,[jade,red,plum][(j+k)%3])
    fitting('PROP-journey-abacus')
    for s in sides:
        barrel('Support',(s*.795,0,.58),.054,1.161,brass,n=8)
    for j in range(3):
        z=.216+j*.334
        line('Counting wire',(-.819,0,z),(.819,0,z),.025,gold)
        for k in range(5):
            block('Flag bead',(-.582+k*.225+(.251 if k>j else 0),-.044,z),(.184,.106,.204),[red,jade,bone][j],.024)
    fitting('PROP-origin-weather-glass')
    barrel('Glass tube',zero+Z*.924,.336,1.716,sky,n=16)
    for z in [.161,1.742]: barrel('Clasp',(0,0,z),.431,.139,gold,n=16)
    for k in range(3):
        floret((0,-.316,.476+k*.474),.182,[red,teal,plum][k])
    fitting('PROP-neighbour-customs-arch')
    for i in sides:
        column((i*1.133,0,0),.782,1.553)
    arc('Hood',(0,0,1.394),1.147,.128,brass,0,pi,X,Z,17,.622)
    for n in range(-2,3):
        block('Customs gate',(n*.42,0,.548),(.372,.142,.987),cherry,.035)
        kite('Stud',(n*.42,-.11,.74),.105,.12,glint)
    fitting('PROP-origin-charter-stencil')
    p=panel((0,0,.887),2.128,1.339,teal)
    pts=[at(p,x,z) for x,z in [(-1,.542),(-.183,.569),(.367,.362),(.09,.231),(.288,.066),
         (-.191,-.023),(-.313,-.318),(-.887,-.517),(-1,-.117)]]
    mesh('Coast',pts,[tuple(range(len(pts)))],paper)
    for x,z in [(.541,.06),(.677,-.122),(.863,-.27)]:
        kite('Island',at(p,x,z),.087,.105,gold)
    for h in [-.38,.43]:
        line('Gauge',at(p,-.919,h,.063),at(p,.437,h,.063),.032,gold)
    for x in [-.911,.417]:
        line('Length stop',at(p,x,-.431,.069),at(p,x,.527,.069),.036,gold)
    fitting('PROP-reflection-screen')
    for i in sides:
        barrel('Foot',(i*.632,0,.317),.085,.637,brass,n=7)
    p=V((0,.123,1.625))
    for d,r,h,m in [(0,1.189,1.316,gold),(.098,1.097,1.214,blue),(.166,.951,1.06,sky)]:
        ball('Silver backing',p+F*d,(r,.137,h),m,20,face)
    for k in range(3):
        q=at(p,.671-.254*k,.731,.43)
        braid('Glint',[q,q-X*.726-U*1.317],.043 if k==1 else .022,cream)
    for i in sides:
        for k in range(3):
            q=at(p,i*(1.104-.103*(k%2)),(k-1)*.536,.451)
            barrel('Border',q,.242,.081,gold,F,12)
            barrel('Client mirror',q+F*.066,.194,.081,celadon if i<0 else teal,F,12)
    frame('silver_crab',(7.564,2.013,.885))
    crab(zero,.848,cream)
    for x,y,z in [(-8.69,2.116,3.044),(-3.29,2.043,3.83),(.04,.85,2.329),(4.73,2.87,2.81),(7.886,1.78,2.55)]:
        light('Gallery lamp',(x,y,z),.34)


if name=='W14':
    parliament()
    assert used==set(mounts),set(mounts)-used
    save()


def book(p,w,h,m):
    """A bound volume with folded pages, cover boards, spine and marker."""
    p=V(p)
    block('Page block',p,(w,.609*w,.733*h),paper)
    for i in sides:
        block('Boards',p+Z*h*.412,(w*1.033,.632*w,.18*h),m,.009)
    barrel('Spine',p-X*w*.482,h*.517,.64*w,m,Y,8)
    block('Bookmark',p+X*w*.132-Y*w*.334-Z*h*.161,(w*.104,.048,h*.714),red)


def archive():
    """A book-lined rotunda, greenhouse clerestory, reading lights and twin carpets."""
    frame('reading_room')
    block('Wall',(0,10.7,.216),(46,.63,21),teal)
    block('Library floor',(0,6.32,.18),(42,6.33,.392),wood)
    for i in sides:
        for j in range(5):
            x=(2.566+j*2.536)*i
            y=8.44-j*.734
            m=cherry if i<0 else teal
            block('Bookcase',(x,y,.83),(2.508,1.074,6.394),char)
            for s in sides:
                block('Upright',(x+s*1.213,y-.62,2.46),(.104,.307,4.676),cedar)
            for k in range(5):
                z=.477+k*.719
                block('Shelf',(x,y-.658,z),(2.419,.638,.118),wood)
                block('Shelf edge',(x,y-.971,z+.02),(2.431,.024,.038),gold)
                if k<2 and j<3: continue
                for l in range(10):
                    if (k+l+j)%13==2: continue
                    a=x+(l-4.5)*.226
                    h=ran(.325,.627)
                    b=V((a,y-.69,z+.06+h/2))
                    block('Volume',b,(.206,.416,h),pick([plum,red,jade,reed,blue,stone,wood,teal]))
                    if j<3:
                        block('Title',b-Y*.222+Z*.14*h,(.148,.026,.066),gold if l%2 else paper)
                        block('Tail band',b-Y*.222-Z*h*.276,(.18,.026,.022),brass)
            z=4.113
            block('Clerestory',(x,y,z+.617),(2.5,.31,2.196),sky)
            for j2 in range(4):
                a=x+(j2-1.5)*.6
                line('Mullion',(a,y-.22,z-.623),(a,y-.22,z+1.356),.051,teal,5)
                kite('Glass',(a+.28,y-.216,z+.207),.263,.511,aqua if j2%2 else bone)
            for r,d in [(.108,0),(.045,.161)]:
                arc('Lantern arch',(x,y-.322,z+.033),1.23,r,gold if d else wood,0,pi,X,Z,18,1.045+d)
            column((x-i*1.27,y-1.109,.132),1.143,5.347,m)
            if j%2:
                line('Reading chain',(x,y-1.434,5.43),(x,y-1.434,3.89),.034,brass)
                pendant((x,y-1.434,3.488),1.28)
            for k in range(3):
                x2=x+.871*i-.749*i*k
                block('Drawer',(x2,y-1.014,1.294),(.693,.41,.733),m)
                block('Card index',(x2,y-1.238,1.361),(.451,.065,.171),bone)
                nail((x2,y-1.281,1.156),.06,gold)
        for j in range(2):
            x=(10.318+j*1.89)*i
            y=.72-j*.687
            block('Bookcase',(x,y,3.861),(1.616,.688,7.776),char)
            for k in range(7):
                z=.121+k*.884
                block('Shelf',(x,y-.564,z),(1.647,.755,.167),cedar)
                if k%3==2:
                    for n in range(3):
                        book((x+.136*(n%2),y-.655,z+.195+n*.218),1.07,.202,pick((plum,red,teal)))
                else:
                    for n in range(5):
                        a=x+(n-2)*.286
                        h=ran(.506,.722)
                        block('Ledger',(a,y-.579,z+.087+h/2),(.257,.581,h),pick([violet,cherry,teal,jade,reed]))
                        block('Title',(a,y-.875,z+.538),(.181,.03,.123),gold)
            column((x-.811*i,y-.929,0),1.211,7.637,plum)
            pendant((x-.592*i,y-1.213,3.457),1.154)
            line('Chain',(x-.592*i,y-1.213,3.835),(x-.592*i,y-1.213,7.417),.024,gold)
        # Tucked side drapes recall the awnings without hiding the piles of books.
        for k in range(3):
            def hem(t):
                return V((i*(1.224+t*8.126),5.991-.82*t+.034*k,5.956-.137*k-1.731*sin(pi*t)))
            pts=[hem(j/22)+Z*z for j in range(23) for z in [-.203,.394]]
            mesh('Gathered silk',pts,panels(2,23,False),cherry if not k%2 else red)
            braid('Hem',[v+F*.024 for v in pts[::2]],.036,gold)
        braid('Drapery cord',[(i*1.826,4.955,4.15),(i*2.652,5.102,3.77),(i*3.85,5.313,3.928),
              (i*4.433,5.003,4.053)],.041,gold)
    tiles=[col('Jade tiles '+str(j),c) for j,c in enumerate(['28424d','334151','3e4a54','39505c','3e535b','38545e'])]
    floor(jade,tiles)
    frame('return_carpets')
    for i in sides:
        m=red if i<0 else blue
        def track(t,w): return V((i*(5.337-4.942*t+w),-4.115+9.124*t,.027))
        mesh('Return queue',[track(t,w) for t in (-.6,1) for w in [-.776,.776]],[((0,1,3,2) if i>0 else (2,3,1,0))],m)
        for side in sides:
            for delta in [.743,.612]:
                line('Carpet braid',track(-.6,side*delta),track(1,side*delta),.02,gold,5)
            for j in range(-10,15):
                t=.018+j*.058
                line('Guide',track(t,.389*side)+Z*.009,track(t+.033,.389*side)+Z*.009,.018,bone,5)
        for k in range(-7,12):
            q=track(.03+.073*k,0)+Z*.009
            if i<0:
                kite('Rose tile',q,.222,.245,rose,X,Y)
            else:
                oval('Bell tile',q,.199,.205,.006,celadon,9)
            kite('Centre',q+Z*.005,.069,.117,m,X,Y)
        for k in range(4):
            p=V((i*(4.493+k*1.304),.103,.025))
            barrel('Queue post',p+Z*.377,.043,.751,brass,n=8)
            barrel('Base',p+Z*.066,.153,.119,gold,n=8)
            nail(p+Z*.811,.109,gold)
            if k:
                braid('Velvet rope',[p+Z*.669,p-X*.668*i+Z*.41,p-X*1.304*i+Z*.669],.053,m)
    frame('twin_funnels')
    # Folded letters travel overhead to keep the two floor queues clear.
    frame('flying_books')
    for i in sides:
        x=i*6.811
        for j in range(2):
            p=V((x+i*.683*j,5.723-j*.413,3.194+.294*j))
            envelope(p,.631 if not j else .501,red if i<0 else blue)
            for s in sides:
                braid('Paper wing',[p+X*.249*s,p+X*.401*s+Z*.03,p+X*.553*s+Z*.225],
                      [.056,.133,.004],paper)
            line('Threads',p,p+Z*2,.012,brass)
    frame('funnel_rims')
    for i in sides:
        x=1.473*i
        column((x,6.349,0),1.018,3.887)
        arc('Lintel',(0,6.35,3.711),1.458,.128,gold,0,pi,X,Z,20,1.15)
        pts=[(i*.406,5.69,1.14),(i*.496,4.614,1.137),(i*.632,3.476,.741),(i*.82,2.076,.624),
             (i*1.366,1.277,.589)]
        braid('Half pipe',pts,.212,brass)
        braid('Rib',[V(q)+Z*.196 for q in pts],.034,glint)
        for n in (1,2,3):
            barrel('Ring',pts[n],.245,.106,gold,Y,10)


def veronica():
    fitting('MODEL-veronica-the-vrf-rabbit')
    # A travelling bureau coat, a tiny cap, and two separately curved lop ears.
    for i in sides:
        ball('Shoe',(i*.328,-.112,.144),(.274,.396,.143),cherry,9)
        ball('Tailcoat',(i*.547,.102,.641),(.233,.539,.593),teal,10,(0,-i*.339,0))
    ball('Coat',(0,0,.926),(.735,.521,.804),jade,14)
    ball('Tucker',(0,-.286,1.064),(.446,.417,.569),cream,12)
    for z in [.809,1.01,1.201]:
        nail((0,-.687,z),.057,gold)
    for i in sides:
        ball('Arm',(i*.671,-.15,1.119),(.211,.239,.512),jade,10,(0,-i*.62,0))
        ball('Cuff',(i*.832,-.27,.844),(.195,.21,.125),reed,8)
        ball('Paw',(i*.861,-.332,.736),(.185,.206,.181),bone,9)
        ball('Bow',(i*.154,-.635,1.421),(.198,.096,.137),red,9,(0,-i*.265,0))
    nail((0,-.676,1.414),.107,gold)
    ball('Fur',(0,-.016,2.063),(.785,.647,.668),cream,17)
    for i in sides:
        pts=[(.41*i,.123,2.437),(.756*i,.113,2.623),(1.095*i,.056,2.536),
             (1.242*i,-.04,2.184),(1.213*i,-.068,1.727),(1.059*i,-.126,1.437)]
        sweep('Lop ear',pts,[.136,.201,.228,.237,.209,.071],bone,9)
        sweep('Inner ear',[V(p)-Y*.161 for p in pts[1:]],[.088,.13,.155,.13,.039],rose,7)
        eye((i*.305,-.544,2.191),.177,bronze)
        arc('Spectacle',(i*.296,-.71,2.26),.224,.029,brass,u=X,v=U,n=19)
        ball('Muzzle',(i*.145,-.59,1.919),(.257,.191,.185),bone,11)
        for j in [-1,0,1]:
            braid('Whisker',[(i*.24,-.752,1.935+j*.031),(i*.503,-.72,1.93+j*.069),
                  (i*.814,-.605,1.919+j*.123)],.012,brass)
    ball('Nose',(0,-.776,2.054),(.123,.091,.089),silk,9)
    line('Bridge',(-.083,-.72,2.268),(.083,-.72,2.268),.029,gold)
    for i in sides: block('Tooth',(i*.055,-.693,1.776),(.091,.121,.119),cream,.011)
    oval('Hat brim',(0,.037,2.733),.582,.458,.098,gold)
    oval('Cap',(0,.046,2.846),.433,.376,.189,cherry,14)
    floret((0,-.375,2.782),.133,plum)


def natalie():
    fitting('MODEL-natalie-the-newt')
    # Flattened tail and splayed toes. The silver cuffs distinguish the two labels.
    p=V((-.112,-.129,.984))
    sweep('Paddle tail',[(.073,.238,.494),(.554,.38,.673),(.992,.323,.876),(1.209,.285,1.194),
          (1.146,.213,1.506)],[.361,.247,.192,.196,.016],coral,9)
    ball('Tail fin',(1.213,.262,1.317),(.249,.112,.463),silk,10,(0,.266,0))
    ball('Long back',(-.014,.076,.626),(.873,.411,.442),red,13)
    ball('Sternum',(-.227,-.167,.652),(.514,.366,.381),rose,11)
    for i in sides:
        q=V((i*.641,-.212,.399))
        line('Foreleg',(-.103,0,.686),q,.174,coral,8,.123)
        barrel('Silver cuff',q,.181,.146,cream,(i,-.19,-.29),9)
        ball('Hand',q+X*i*.193-Y*.062-Z*.021,(.168,.193,.133),coral,8)
        for j in range(3):
            line('Toe',q+X*i*.204-Y*.127-Z*.074,q+V((i*(.191+.104*j),-.268,-.236)),.047,coral,5,.028)
    ball('Broad head',p+Z*.294,(.92,.523,.531),coral,16)
    ball('Lower jaw',p-Y*.196+Z*.083,(.76,.397,.289),bone,12)
    for i in sides:
        q=p+V((i*.486,-.201,.602))
        ball('Brow',q,(.286,.336,.323),coral,12)
        eye(q-Y*.239,.228,blue)
        for j in range(3):
            nail(p+V((i*(.519+.106*j),-.468,.266+j*.041)),.044,reed)
        ball('Nostril',p+V((i*.167,-.529,.342)),.041,shade,7)
    braid('Smile',[p+V((x,-.611+x*x*.312,.176+x*x*.251)) for x in [-.46,-.22,0,.237,.43]],.024,char)


def ministry_birds():
    frame('polly',(5.58,4.134,2.201))
    line('Perch',(-.681,0,.069),(.739,0,.069),.065,gold)
    for i in sides:
        line('Claw',(i*.188,0,.291),(i*.172,-.11,.026),.065,reed)
    ball('Feathers',(0,0,.716),(.433,.388,.528),sprout,11)
    ball('Head',(.093,0,1.18),(.418,.433,.427),sprout,12)
    for s in sides:
        eye((.149+s*.17,-.35,1.271),.133,teal)
        ball('Flight feathers',(s*.346,-.104,.667),(.178,.301,.375),leaves,9,(0,-s*.367,0))
        line('Tail feather',(s*.107,.141,.611),(s*.236-.297,.331,.081),.153,teal,7,.012)
    braid('Beak',[(.165,-.338,1.124),(.261,-.512,1.076),(.217,-.503,.941)],
          [.096,.139,.021],saffron)
    frame('pulley_bracket',(8.19,3.247,2.853))
    line('Raven perch',(-.611,0,.081),(.573,0,.081),.075,brass)
    for i in sides:
        line('Brace',(i*.522,0,.047),(i*.261,.28,-.711),.043,gold)
    frame('rita',(8.19,3.247,2.853))
    ball('Raven',(0,0,.607),(.533,.365,.484),plum,12)
    ball('Crown',(-.143,-.054,1.086),(.503,.447,.475),violet,13)
    for i in sides:
        eye((-.179+i*.211,-.432,1.187),.154,reed)
        for j in range(5):
            v=V((i*(1.311-.153*j),.081,.561+.174*j))
            line('Flight feather',(i*.314,-.035,.433),v,.176,shade if j%2 else plum,8,.04)
            block('Brass slug',v,(.153,.129,.202),gold,.021,(0,i*.168,0))
    line('Beak',(-.183,-.359,1.013),(-.665,-.61,.882),.152,ink,8,.011)
    for i in sides:
        line('Grip',(i*.237,0,.471),(i*.262,-.129,.092),.078,reed)


def ministry():
    marks((-.74,-1.519),{
        'library':(-1.942,-1.441,507,511,-1.752,3.511,1.831,5.768,4.615),
        'villages':(2.346,-1.426,728,511,2.68,2.283,1.557,3.201,3.255),
        'passport':(-5.777,-1.256,281,511,-5.841,1.439,1.168,2.917,1.968),
        'quill':(-8.461,-1.142,92,511,-8.466,2.117,1.445,1.868,2.228),
        'polly':(5.173,-1.629,931,511,5.679,2.828,1.77,2.759,3.871),
        'rita':(8.49,-1.229,1102,511,8.157,3.823,2.323,2.088,3.569),
    },mounts)
    archive()
    furniture()
    veronica()
    natalie()
    ministry_birds()
    fitting('PROP-library-pass-window')
    p=V((0,0,1.049))
    barrel('Round hatch',p,1.039,.188,teal,F,28)
    for j in range(12):
        a=j*tau/12
        v=X*cos(a)+U*sin(a)
        u=X*sin(a)-U*cos(a)
        kite('Rose glass',p+F*.108+v*.643,.208,.339,[gold,coral,celadon,sky][j%4],u,v)
        line('Lead',p+F*.12,p+F*.12+v*1.043,.023,brass,5)
    arc('Window rim',p+F*.132,1.035,.081,gold,u=X,v=U,n=29)
    floret(p+F*.165,.508,plum)
    for s in sides:
        q=p+X*s*1.19-F*.013
        line('Latch',q-Z*.866,q+Z*.563,.054,gold)
        nail(q,.095,white)
    block('Library sill',(0,-.054,.083),(2.446,.908,.161),cedar,.031)
    fitting('PROP-twin-village-bureau')
    for side in sides:
        x=.727*side
        m=cherry if side<0 else blue
        block('Drawer',(x,0,.522),(1.393,1.101,1.024),m,.035)
        block('Drawer rim',(x,-.523,.958),(1.426,.158,.088),gold,.017)
        if side<0:
            pts=[(x+u,y,z) for y in [-.576,.58] for u,z in [(-.729,1.001),(.729,1.001),(0,1.53)]]
            mesh('Peaked roof',pts,[(0,1,2),(5,4,3),(0,3,4,1),(2,1,4,5),(0,2,5,3)],red)
            for s in sides:
                line('Gable trim',(x+s*.721,-.594,1.015),(x,-.594,1.548),.044,gold)
        else:
            ball('Round roof',(x,0,.971),(.703,.547,.586),sky,14)
            arc('Round trim',(x,-.581,.989),.705,.044,gold,0,pi,X,Z,15,.541)
        q=V((x,-.658,.633))
        glyph(panel(q,1.167,.463,m),'RED' if side<0 else 'BLUE',.305)
        glyph(panel((x,-.546,1.198),.691,.38,shade),'10',.263)
        nail((x,-.656,.194),.118,gold)
    fitting('PROP-newts-conversion-basin')
    for side in sides:
        x=.732*side
        for z,m,w,d in [(.432,jade,1.394,.867),(.721,brass,1.481,.177),(.856,celadon,1.307,.15)]:
            oval('Enamel basin',(x,0,z),w*.51,.626,d,m,15)
        braid('Bent spout',[(x+side*.514,0,.593),(x+side*.512,0,1.214),
              (x+side*.107,0,1.24),(x+side*.072,0,1.057)],.081,gold)
        line('Trickle',(x+side*.071,0,1.082),(x+.063*side,0,.943),.04,aqua,6)
        for n in range(3):
            block('Port slip',(x+(n-1)*.294,-.497,.479),(.23,.214,.239),bone,.016,face)
    # The query badge is on the machine, not in either returned book.
    p=V((0,-.731,.642))
    barrel('Round badge',p,.478,.165,gold,F,18)
    barrel('Painted badge',p+F*.097,.401,.114,plum,F,18)
    glyph(p+F*.173,'ECHO',.207,cream)
    fitting('PROP-return-sorting-chute')
    for side in sides:
        x=side*.418
        block('Divided chute',(x,.114,.639),(.809,1.415,1.106),cherry if side<0 else blue,.048)
        for z in (.226,1.166):
            block('Lip',(x,-.589,z),(.784,.135,.101),gold,.018)
        block('Slot',(x,-.61,.646),(.697,.105,.672),shade,.019)
    for s,key,m in [(-1,'red',cherry),(1,'blue',blue)]:
        # No return in the ready pose. Raise the shutter and show an actual
        # volume on its ramp only for a village whose reply arrived.
        q=V((.423*s,2.761,1.107))
        landing=V((s*.478,1.948,1.019))
        frame('library_ramp_'+key,landing)
        block('Landing',(0,0,-.273),(.919,.845,.147),wood,.031)
        block('Gilt lip',(0,-.411,-.271),(.917,.073,.101),gold)
        line('Foot',(0,0,-.963),(0,0,-.342),.078,brass)
        frame('book_'+key,landing,cue=key,value='true',effect='reveal',exposure=1.35)
        book(zero,.843,.408,m)
        for i in sides:
            block('Page edge',(0,-.264,i*.047),(.706,.011,.017),reed)
        if s<0:
            kite('Borrower mark',(0,-.341,.127),.087,.095,gold)
        else:
            barrel('Borrower mark',(0,-.341,.127),.092,.049,gold,F,10)
        frame('shutter_'+key,q-Y*.235,cue=key,value='true',effect='raise',by=.667)
        block('Book gate',zero,(.729,.167,.807),m,.044)
        if s<0:
            kite('Rose',(.0,-.114,0),.209,.27,glint)
        else:
            barrel('Round bell',(0,-.114,0),.211,.084,glint,F,10)
        line('Handle',(-.244,-.144,-.303),(.244,-.144,-.303),.034,gold)
    frame('service_seal',(0,1.461,1.448),cue='settled',value='true',effect='reveal')
    floret(zero,.262,teal)
    fitting('PROP-passport-mill')
    block('Stamp belt',(0,0,.466),(2.724,.913,.584),char,.043)
    for i in sides:
        barrel('Drive',(i*1.016,-.433,.492),.282,.162,gold,F,12)
        floret((i*1.016,-.557,.545),.202,jade)
        barrel('Stamp lever',(i*.865,0,1.138),.091,.829,brass,n=8)
    for j in range(7):
        block('Guide',((j-3)*.218,-.483,.522),(.112,.061,.071),reed)
    block('Press',(0,0,1.481),(1.959,.461,.236),cherry,.026)
    barrel('Handle',(0,-.09,1.204),.115,.519,brass,n=9)
    block('Die',(0,-.09,.936),(.83,.659,.159),gold,.026)
    block('Travel paper',(.363,-.113,.796),(1.163,.635,.054),paper)
    fitting('PROP-source-stencil-veil')
    q=panel((0,.043,.864),1.957,1.398,plum)
    for j in range(3):
        for i in sides:
            block('Slit',at(q,.422*i,.349-j*.327),(.702,.045,.197),bone if not j else wood,.013,face)
            line('Staple',at(q,.411*i-.219,.349-j*.327,.045),at(q,.392*i+.251,.349-j*.327,.045),.025,red)
    fitting('PROP-sequence-comb-binder')
    for j in range(7):
        x=(j-3)*.17
        block('Comb tooth',(x,0,.632),(.118,.224,.881+j*.046),gold)
    block('Spine',(0,0,.157),(1.225,.289,.249),plum,.025)
    fitting('PROP-reverse-footprint-stamp')
    barrel('Stamp heel',(0,0,.296),.473,.549,teal,n=9)
    barrel('Ink well',(0,0,.513),.482,.142,gold,n=9)
    line('Quill',(.092,.014,.597),(-.583,0,2.012),.047,gold)
    for side in sides:
        for j in range(7):
            p=V((-.041-.069*j,0,.928+j*.153))
            q=p+X*side*.333+Z*(.114-.016*j)
            line('Barb',p,q,.104,rose if side<0 else paper,5,.012)
    floret((0,-.463,.273),.233,plum)
    fitting('PROP-tenant-cloak-stand')
    column((0,0,0),.763,1.591,plum)
    for i in sides:
        line('Shoulder',(0,0,1.487),(i*.606,0,1.301),.083,gold)
        block('Fold',(i*.266,0,.876),(.51,.268,.946),red if i<0 else blue,.042,(0,-i*.16,0))
    fitting('PROP-query-badge-lathe')
    barrel('Wheel',(0,0,.581),.399,.139,gold,F,11)
    floret((0,-.128,.641),.324,plum)
    fitting('PROP-policy-fan-switch')
    for j in range(9):
        angle=(j-4)*.304
        p=V((0,0,.322))
        q=p+1.332*(X*sin(angle)+Z*cos(angle))
        line('Fold',p,q,.054,[plum,jade,red][j%3],6,.166)
        nail(q,.057,glint)
    floret((0,-.143,.355),.264,teal)
    fitting('PROP-maples-clause-desk')
    for i in sides:
        block('Leg',(i*1.069,0,.569),(.193,.638,1.097),wood,.028)
        block('Wing',(i*.605,0,1.112),(1.165,.951,.206),cherry,.021)
        block('Document',(i*.601,-.01,1.232),(.936,.751,.053),paper)
        for j in range(4): block('Clause',(i*.613,-.232+j*.129,1.269),(.55,.029,.015),wood)
    fitting('PROP-feedback-return-pulley')
    for i in sides:
        p=V((i*.716,0,1.044+i*.48))
        barrel('Spool',p,.362,.262,brass,F,13)
        floret(p+F*.191,.286,plum)
    braid('Feedback loop',[(-.736,0,.18),(-1,0,.571),(-.862,0,.871),(.644,0,1.877),(.978,0,1.687),
          (.897,0,1.337),(-.576,0,.216),(-.736,0,.18)],.045,gold)
    fitting('PROP-ravens-dye-pot')
    loom('Dye pot',zero,[(0,.331),(.442,.511),(.722,.231),(.774,.308)],violet,13,.791)
    barrel('Band',(0,0,.413),.513,.106,gold,n=13)
    braid('Nozzle',[(0,0,.657),(-.105,0,1.132),(-.411,0,1.031)],.096,brass)
    for i in sides:
        for x,y,z in [(1.983,2.318,2.321),(4.97,1.342,3.382),(8.806,1.292,3.552)]:
            light('Paper light',(x*i,y,z),.472)


if name=='W15':
    ministry()
    assert used==set(mounts),set(mounts)-used
    save()


def frond(p,angle,length,m,width=.24):
    """One folded leaf, midrib leaning out of the arch."""
    p=V(p)
    v=length*(U*cos(angle)+X*sin(angle))
    u=length*width*(-U*sin(angle)+X*cos(angle))
    pts=[p,p+v*.32+u*.66,p+v*.727+u*.582,p+v,p+v*.582-u,p+v*.28-u*.483,
         p+v*.47+F*length*.107]
    mesh('Folded reed',pts,[(6,(j+1)%6,j) for j in range(6)],m)


def foliage(p,k,lit=False):
    p=V(p)
    for j in range(9):
        a=(j-4)*.472+ran(-.263,.263)
        frond(p+F*ran(-.16,.142),a,k*ran(.555,1.311),pick((sprout,leaves,jade) if lit else (teal,jade,leaves)))
    for i in range(3):
        q=p+V((ran(-.49,.49),-.261,ran(.153,.46)))*k
        ball('Seed',(q),k*ran(.037,.083),pick((coral,saffron,fire)),6)


def note(p,k,m=glint):
    p=V(p)
    for i in [0,1]:
        q=p+X*i*.334*k+U*i*.112*k
        ball('Quaver',q,(.158*k,.085*k,.103*k),m,8,(-.191,-.355,0))
        line('Stem',q+X*.105*k,q+X*.105*k+U*.555*k,.032*k,m,5)
    line('Beam',p+X*.099*k+U*.511*k,p+X*.442*k+U*.63*k,.062*k,m,5)


def flute_tree():
    horizon(['873458','f28d68','b43f67','633c80','1b2549','121a3a','0f1627'])
    frame('sunset_through_the_grove')
    sun=col('Melon moon','ffdb88',0,.916)
    pine=col('Horizon','482553',0,.092)
    deep=col('Wet bark','231c36')
    twilight=col('Evening leaves','134c48')
    twilight_blue=col('Night river','1e3754',.08)
    p=V((-.131,14.568,-.504))
    barrel('Moon',p,1.352,.216,sun,F,36)
    arc('Moonlight',p+F*.168,1.452,.019,glint,u=X,v=U,n=48)
    for k in range(89):
        x=ran(-13,13)
        z=ran(-1.71,3.88)
        q=(x,16.1,z)
        if k%5: kite('Spark',q,.017,.039,paper)
        else: star(q,ran(.045,.099),white,4)
    for j in range(17):
        x=(j-8)*1.57
        top=ran(-.287,.974)+.16*abs(x)
        mesh('Blue hill',[(x-1.9,13,-3.51),(x+.07,13,top),(x+1.611,13,-3.51)],[(0,2,1)],pine)
    for i in sides:
        for j in range(13):
            x=i*(j+2.168)
            h=ran(.33,1.854)+.306*j
            y=ran(9.417,12.452)
            m=pick((pine,deep,twilight))
            line('Mast',(x,y,-.546),(x-.213,y,h+.28),.247,m,7,.096)
            for l in range(3):
                ball('Evening grove',(x+ran(-.49,.49),y,h+.199*l),(.952,.789,.707),m,7)
    block('Reflecting pool',(0,7.216,-.489),(42,9.552,.843),twilight_blue)
    for j in range(141):
        x=ran(-12,12)
        block('Ripples',(x,ran(4.118,11.91),-.064),(ran(.172,.831),.048,.008),
              pick((jade,sky,teal,pale) if abs(x)>2 else (silk,reed,saffron,rose)))
    # A distant village and its broken reflection locate the far bank.
    # Keep the water highlights dim behind the conductor's moving branch.
    frame('moonlit_ford')
    edge=col('Distant reeds','306275',.08,.12)
    reflected=col('Reflected moon','e35864',.12,.33)
    for i in sides:
        for j in range(15):
            p=V((i*(.74+.697*j),11.979,-.046))
            k=ran(.113,.311)
            ball('Shore',p,(.529,.159,k),pine,8)
            for n in range(4):
                frond(p+X*(n-1.5)*.173-Y*.142,(n-2)*.367,ran(.081,.319),edge,.339)
        for j in range(6):
            x=i*(1.435+.841*j)
            q=V((x,12.633,.096))
            h=ran(.313,.579)
            block('Lantern house',q+Z*h*.473,(.58,.47,h),deep,.02)
            barrel('Thatched spire',q+Z*(h+.13),.47,.437,wood,n=7,end=.028)
            for n in [-1,1]:
                block('Window',q+X*n*.124-Y*.239+Z*h*.406,(.078,.036,.136),fire,.02)
                block('Village reflection',(x+n*.121,11.1,-.046),(.08,.46,.018),reed)
            nail(q+Z*(h+.348),.049,glint)
    for j in range(43):
        y=ran(8.456,11.92)
        x=ran(-.774,.774)*(y-6.32)*.23
        block('Moon reflection',(x,y,-.047),(ran(.136,.658),ran(.026,.104),.02),
              pick([reflected,reed,coral,silk,glint]))
    for i in sides:
        for j in range(11):
            x=i*ran(1.397,6.529)
            y=ran(5.482,9.763)
            p=V((x,y,-.043))
            r=ran(.147,.396)
            oval('Lily pad',p,r,.769*r,.029,edge if j%2 else leaves,10)
            if j%3: continue
            for a in [-1.235,-.623,0,.623,1.235]:
                frond(p+Z*.041,a,r*.75,orchid if j%2 else rose,.38)
            nail(p+Z*.137+F*.041,.046,fire)
    for i in sides:
        frame('great_oak_'+str(i))
        for j in range(2):
            x=i*(9.837+j*2.686)
            y=2.038-j*2.538
            def pt(dx,dz,dy=0): return V((x-i*dx,y+dy,dz))
            def branch(path,radii,m=wood):
                points=[pt(*q) for q in path]
                sweep('Bough',points,radii,m,9)
                for k in sides:
                    groove=[v+V((k*.26*r,-.946*r,0)) for v,r in zip(points,radii)]
                    braid('Bark',groove,[r*.052 for r in radii],cedar if k==1 else char)
            branch([(-.443,-.552),(.323,.465),(-.118,1.993),(.227,3.64),(.078,4.82),(.871,6.027),(.754,8.338)],
                   [1.394,.972,.644,.762,.566,.392,.283],char)
            branch([(.107,2.808),(.612,3.619,.557),(1.197,4.274,.477),(2.897,4.421,.437),(4.496,5.672,.591)],
                   [.439,.403,.309,.205,.063])
            branch([(.104,4.811),(-.759,5.401),(-1.872,6.267),(-2.117,8.297)],[.403,.291,.243,.071])
            for k in range(4):
                theta=(k-1.5)*1.121
                branch([(.104,1.181),(.559*cos(theta),.433,.454*sin(theta)),
                     (.94*cos(theta),.198,.937*sin(theta)),(1.617*cos(theta),.03,1.517*sin(theta))],
                     [.308,.272,.154,.066],wood)
            for q,scale in [((1.002,4.382),1.113),((2.253,4.456),1.208),((3.459,4.878),1.147),
                       ((.741,5.991),1.431),((-.772,5.641),1.591),((-.715,.54,-.137),.906)]:
                foliage(pt(*q),scale,j==0 and q[0]>1)
            for n in range(3):
                q=pt(1.037+n*1.11,4.417+n*.216,.522)
                line('Hanging vine',q,q-Z*.621,.024,leaves,5)
                pendant(q-Z*.845,.937 if n!=1 else 1.244,fire if n%2==0 else aqua)
    frame('canopy')
    for i in sides:
        for j in range(5):
            p=V((i*(.82+j*1.143),6.991,5.455+.157*j))
            foliage(p,1.565,False)
        for k in range(4):
            x=i*(2.431+k*1.173)
            a=V((x,5.144,6.05))
            b=V((x-i*.128,5.071,3.771+.207*k))
            braid('Vine',[a,(a+b)*.5+X*.141,b],.028,leaves)
            for d in range(3):
                frond(b+Z*(.279+.181*d),i*(-1)**d*1.935,.456,leaves)
            note(b,.671,fire)


def forest_stage():
    frame('soundboard')
    board=[col('Pearwood '+str(i),code) for i,code in enumerate(
        ['713d39','653a3e','77403a','80473c','9b5745','8d4849'])]
    block('Understage',(0,-3.019,-.154),(46,15.982,.248),char)
    for j in range(-13,14):
        a=.91*j
        mesh('Splayed boards',[(a*2.103-.953,-8,0),(a*2.103+.953,-8,0),
             (a*.849+.381,4.68,0),(a*.849-.381,4.68,0)],[(0,1,2,3)],pick(board))
        for i in [0,1,2]:
            block('Plank seam',(a*1.38,(-2.296+i*1.056),.003),(.039,.122,.006),brass)
    for c in range(5):
        pts=[(j,-1.049-.193*c-.58*cos(j*.491),.017) for j in range(-16,17)]
        braid('Staff',pts,.014,gold)
    for k in range(-8,9):
        x=k*1.563
        y=-1.371-.574*cos(x*.491)-.221*sin(x)
        oval('Note head',(x,y,.021),.161,.117,.011,glint,10)
        line('Stem',(x+.128,y,.024),(x+.128,y+.476,.024),.022,gold,4)
    for i in sides:
        frame('musicians_wing_'+str(i))
        for j in range(5):
            foliage((i*(9.723+j*.715),-1.794-.719*j,.069),1.061+j*.147,j%2==0)
        for j in range(8):
            q=V((i*(8.746+.332*j),-2.917-ran(-.297,.317),0))
            k=ran(.298,.962)
            line('Flower stem',q,q+Z*k,.03,leaves,5)
            for n in range(4):
                a=tau*n/4
                ball('Petal',q+Z*k+.108*(X*cos(a)+U*sin(a)),.091,coral if j%2 else orchid,7)
            ball('Stamen',q+Z*k+F*.048,.089,fire,7)
    frame('branch_landings')
    for key,(x,y,z,w,d,h,station) in mounts.items():
        if key=='spec007:MODEL-rupert-the-rp-red-panda': continue
        q=V((x,y,z))
        if z>.38:
            p=V((x+(.391 if x>0 else -.391),y+.191,0))
            for s in sides:
                braid('Forked support',[p,q*.721+p*.279+X*s*.081,q+X*s*w*.378-Z*.089],
                      [.235,.164,.098],wood)
        rad=w*.542
        oval('Petal stage',q-Z*min(.127,z*.5),rad,d*.547,min(.254,z),teal if z<.41 else wood,19)
        oval('Gilt rim',q-Z*.066,rad+.013,d*.562,.045,gold,19)
        oval('Felt',q-Z*.009,rad*.966,d*.538,.017,plum,19)
        oval('Shadow',q+Z*.001,rad*.644,d*.348,.003,shade,15)
        if z>.464:
            for n in range(5):
                a=(n-2)*.433
                frond(q+V((rad*sin(a),-d*.539*cos(a),-.137)),pi+.684*a,.44,leaves if n%2 else jade)
    # An orchestra on the curling limbs of a paired canopy.
    for i in sides:
        for j in range(2):
            x=i*(4.56+j*.554)
            y=5.281+j
            p=V((x,y,1.427+j*.887))
            sweep('Concert branch',[(10.221*i,3,1.266),(8.411*i,4.222,.63+j*.759),
                  (6.529*i,5.15,1.341+j*.537),p,p-X*i*1.17+Z*.336],
                  [.457,.378,.237,.194,.037],wood,8)
            if j: foliage(p+X*i*.681,.971,True)
    for i in range(21):
        q=V((ran(-8.9,8.9),ran(4.894,6.765),ran(.837,4.391)))
        nail(q,.031,fire)


def pimothy():
    fitting('MODEL-pimothy-the-pim-penguin')
    for i in sides:
        q=V((i*.385,-.071,.139+(.153 if i<0 else 0)))
        ball('Dancing foot',q,(.371,.446,.12),saffron,10,(0,.16*i,0))
        for j in range(3):
            ball('Toe',q+V(((j-1)*.171,-.327,0)),(.126,.194,.101),saffron,7)
        p=V((i*.594,.135,1.437))
        end=V((i*1.497,-.164,1.834 if i>0 else 1.312))
        sweep('Flipper',[p,p+X*i*.271-U*.118,p*.194+end*.806-U*.181,end],
              [.272,.241,.132,.029],ink,9)
        braid('Binding',[p-Y*.266,p+X*i*.282-U*.177-Y*.223,p*.18+end*.82-U*.232-Y*.116,end],
              [.051,.061,.037,.007],bone)
    ball('Tails',(0,.049,1.15),(.748,.611,1.009),ink,16)
    ball('Shirt',(0,-.344,1.144),(.554,.442,.764),cream,16)
    for j in range(3):
        nail((0,-.798+j*.026,1.027+j*.196),.051,shade)
    ball('Head',(0,-.035,2.217),(.81,.689,.796),ink,17)
    for i in sides:
        ball('Mask',(i*.247,-.413,2.272),(.396,.309,.511),cream,12,(0,i*.19,0))
        eye((i*.274,-.627,2.456),.183,teal)
        ball('Bow tie',(i*.187,-.647,1.736),(.221,.121,.156),red,10,(0,-i*.321,0))
        ball('Blush',(i*.442,-.643,2.112),(.113,.039,.061),rose,8)
    line('Bill',(0,-.558,2.204),(0,-.894,2.037),.185,saffron,10,.062)
    ball('Tie pin',(0,-.742,1.749),.12,coral,9)
    for k in range(3):
        line('Crest',(.096*k-.081,.066,2.881),(.194*k-.276,.125,3.064-k*.053),.073,ink,7,.009)


def rupert():
    fitting('MODEL-rupert-the-rp-red-panda')
    trail=[(-.026,.285,.545),(-.311,.219,.253),(-.738,.047,.224),(-1.101,-.078,.335),
           (-1.279,-.182,.604),(-1.27,-.179,.853),(-1.114,-.268,1.014),(-.928,-.319,.976)]
    for i in range(len(trail)-1):
        a,b=map(V,trail[i:i+2])
        line('Tail band',a,b+(b-a)*.041,.222-.01*i,bronze if i%2 else saffron,10,.212-.01*i)
        ball('Tail curl',a,.218-.01*i,bronze if i%2 else saffron,9)
    ball('Body',(.238,0,.638),(.858,.598,.603),auburn,13)
    for i in sides:
        ball('Hindleg',(.285+i*.519,-.285,.285),(.303,.331,.214),shade,10)
        ball('Paw',(.31+i*.352,-.518,.622),(.233,.184,.324),char,10)
    ball('Face',(.237,-.079,1.462),(.903,.672,.746),auburn,17)
    for i in sides:
        q=V((.235+i*.613,-.057,2.027))
        ball('Ear rim',q,(.248,.202,.411),cream,11,(0,.344*i,0))
        ball('Ear',q-Y*.136,(.168,.082,.293),bronze,10,(0,.344*i,0))
        q=V((.237+i*.375,-.559,1.582))
        ball('Brows',q+Z*.085,(.356,.152,.307),bone,10,(0,i*.532,0))
        ball('Tear',q-Z*.066,(.252,.17,.248),bronze,10)
        eye(q-Y*.116,.169,bronze)
        braid('White whisker',[(.236+i*.382,-.698,1.466),(.237+i*.548,-.598,1.343),
              (.237+i*.812,-.472,1.293)],[.088,.135,.05],bone)
    ball('Chin',(.237,-.568,1.291),(.36,.256,.246),bone,11)
    ball('Snout',(.237,-.818,1.411),(.144,.072,.088),shade,9)
    floret((.237,-.641,.843),.194,teal)


def conch(p,k,m=rose):
    """Nine sculpted ribs open into a scalloped back."""
    p=V(p)
    for j in range(9):
        a=(j-4)*.207
        v=X*sin(a)+U*cos(a)
        q=p+v*k*(.873 if j%2 else .931)
        line('Shell flute',p,q,.063*k,m if j%2 else bone,7,.125*k)
        ball('Scallop',q,.125*k,m if j%2 else bone,7)
        if j%2==0: line('Rib',p+F*.063,q+F*.104,.023*k,gold,5)
    oval('Cushion',p+F*.147*k,.511*k,.297*k,.139*k,silk,12)
    nail(p+F*.151*k,.094*k,white)


def keyboard(w,k,z):
    for i in range(k):
        a=(i+.5-k/2)*w/k
        block('Key',(a,-.393,z),(w/k*.912,.391,.391),bone,.012,face)
        if i%7 in (1,2,4,5,6):
            block('Sharp',at((a-w/k*.5,-.398,z),0,.095,.221),(.057,.101,.252),ink,.009,face)


def harmonium():
    fitting('PROP-choir-loan-harmonium')
    block('Organ bench',(0,0,.715),(2.381,.826,1.347),cherry,.063)
    for i in sides:
        column((1.118*i,-.311,0),.561,1.461,plum)
    block('Bellows',(0,.125,1.116),(2.021,.787,.96),plum,.039)
    for j in range(17):
        block('Ribs',((j-8)*.114,-.303,1.232),(.036,.078,.635),gold)
    keyboard(2.03,14,.534)
    floret((0,-.441,1.312),.264,jade)
    fitting('PROP-silent-conductors-clock')
    for s in sides:
        line('Metronome frame',(s*.402,0,.086),(s*.144,0,1.647),.069,gold,6)
    p=V((0,0,.861))
    barrel('Face',p,.43,.19,cream,F,17)
    arc('Rim',p+F*.113,.438,.039,gold,u=X,v=U,n=17)
    for a in (pi*.47,-.636):
        line('Hand',p+F*.174,p+F*.174+.339*(X*cos(a)+U*sin(a)),.029,char,5)
    nail(p+F*.184,.063,red)
    frame('new_join',(5.02,.781,2.593),cue='ticket',value='true',effect='reveal')
    note((-.215,0,-.302),1.189,aqua)


def concert():
    marks((-2.856,-1.489),{
        'pimothy':(-2.077,-1.528,457,511,-.677,2.27,2.343,4.734,5.493),
        'harmonium':(5.17,-1.286,887,511,5.014,1.26,1.48,2.496,2.691),
        'rupert':(-4.392,-1.223,273,511,-4.674,4.58,3.112,3.024,2.531),
        'organ':(7.898,-1.331,1098,511,7.895,3.124,2.172,2.582,3.205),
        'baton':(2.03,-1.327,661,511,2.424,1.537,1.443,1.33,2.449),
        'shells':(-7.131,-1.547,88,511,-7.097,1.351,1.04,2.174,1.807),
    },mounts)
    # Leave all five listener seats visible at Pimothy's stop.
    scene.objects['W16_photon_pimothy'].location.x=-2.891
    flute_tree()
    forest_stage()
    pimothy()
    rupert()
    harmonium()
    fitting('PROP-listener-shell-seats')
    for i in [-2,-1,0,1,2]:
        p=V((i*.624,.026+.075*abs(i),.314+.074*abs(i)))
        barrel('Seat',p-Z*.161,.224,.331,brass,n=8)
        conch(p,.411,rose if i%2 else coral)
    fitting('PROP-alias-organ')
    for k in range(9):
        x=(k-4)*.288
        height=3.079-.141*abs(k-4)-.026*(k-4)**2
        barrel('Pipe',(x,0,height*.512),.131,height*.968,reed if k%2 else brass,n=10)
        barrel('Pipe lip',(x,0,height),.151,.085,gold,n=10)
        barrel('Pipe mouth',(x,0,height+.047),.103,.018,shade,n=9)
        block('Reed slit',(x,-.126,height-.303),(.148,.053,.091),ink)
    block('Case',(0,.022,.666),(2.763,.849,1.241),plum,.053)
    for k in range(23):
        block('Rake tooth',((k-11)*.108,-.472,.981),(.063,.078,.421),gold)
    for k in range(5):
        nail(((k-2)*.44,-.48,1.34),.078,aqua)
    keyboard(2.49,18,.529)
    block('Pedal',(0,-.606,.121),(.645,.316,.109),gold,.023)
    fitting('PROP-meeting-tree-dais')
    for k in range(3):
        oval('Turntable',(0,0,.107+k*.213),1.619-.079*k,.819-.033*k,.214,
             [wood,gold,plum][k])
    for k in range(5):
        q=V(((k-2)*.479,-.73+.097*abs(k-2),.295))
        kite('Standing leaf',q,.145,.205,teal)
    fitting('PROP-router-balcony')
    block('Horn box',(0,0,.377),(2.24,1.01,.725),cherry,.039)
    for i in sides:
        line('Horn',(i*.114,0,.676),(i*.756,-.281,1.079),.099,brass,11,.349)
        barrel('Mouth',(i*.769,-.312,1.091),.294,.089,gold,F,11)
        barrel('Throat',V((i*.769,-.312,1.091))+F*.061,.226,.044,ink,F,11)
    for j in range(8):
        block('Decorative rail',((j-3.5)*.264,-.509,.429),(.052,.041,.488),gold)
    fitting('PROP-soloists-riser')
    for j in range(3):
        oval('Platform',(0,0,.169+j*.39),.99-.155*j,.541-.061*j,.36,[wood,red,gold][j])
    note((-.114,-.093,1.023),.527,white)
    fitting('PROP-wrong-way-windbreak')
    for k in range(4):
        a=(k-1.5)*.249
        block('Fin',(a,0,1.039),(.249,.211,1.986-.326*abs(k-1.5)),cherry if k%2 else plum,.037,(0,0,.318))
        nail((a,0,2.019-.212*abs(k-1.5)),.062,fire)
    fitting('PROP-penguins-branch-baton')
    barrel('Rest',(0,0,.186),.389,.371,teal,n=9,end=.22)
    line('Baton',(-.221,0,.233),(.047,0,1.673),.067,gold,7,.045)
    for i in [-1,0,1]:
        line('Fork',(.047,0,1.673),(.482*i,0,2.297-abs(i)*.22),.052,gold,6,.021)
        nail((.482*i,0,2.297-abs(i)*.22),.089,aqua)
    fitting('PROP-source-duet-shells')
    for i in sides:
        conch((i*.537,-.025,.337),.826,silk)
        oval('Seat support',(i*.536,0,.186),.458,.335,.371,wood,12)
    braid('Selector',[(-.653,-.304,.437),(0,-.416,.261),(.647,-.304,.438)],.062,glint)
    floret((0,-.411,.292),.169,jade)
    fitting('PROP-rendezvous-speaking-wire')
    for i in sides:
        column((i*1.058,0,0),.782,.956,wood)
        line('Speaking cup',(i*1.079,0,.92),(i*1.079,-.29,1.09),.125,brass,12,.235)
        barrel('Speaking drum',(i*1.079,-.327,1.129),.19,.045,teal,F,12)
    braid('Speaking wire',[(-1.042,0,.871),(0,0,.549),(1.042,0,.87)],.033,gold)
    fitting('PROP-flood-curtain')
    for k in range(9):
        x=(k-4)*.253
        h=1.959+.218*cos(k*.817)
        block('Silk',(x,.05,h*.5),(.244,.187,h),cherry if k%2 else red,.024)
        kite('Tassel',(x,-.079,.188+.075*abs(k-4)),.106,.155,glint)
        if k%2==0: line('Piping',(x,-.058,.347),(x,-.058,h),.021,gold,5)
    note((-.253,-.199,.89),1.372,paper)
    # A conductor's music stand is the close-up. Its ticket remains sealed
    # until the relevant tree has actually been selected.
    frame('score_stand',(-.03,1.917,1.691))
    barrel('Leg',(0,0,-.646),.087,1.066,gold,n=10)
    panel((0,0,0),1.636,.717,teal)
    frame('unread_score',(-.03,1.733,1.789),cue='reported',value='true',effect='retire')
    envelope(zero,.966,red)
    for cue,code in [('shared','RP'),('solo','NORTH')]:
        frame('read_'+cue,(-.03,1.733,1.789),cue='tree',value=cue,effect='reveal')
        glyph(zero,code,.405 if cue=='shared' else .281,white)
    frame('pointer',(.016,1.64,1.71),cue='tree',value='solo',effect='across',by=1.426)
    kite('Marker',(-.759,-.083,0),.066,.114,glint)
    def signal(points,mark):
        # A dark selvedge keeps the trail distinct where it crosses moonlight.
        braid('Bound edge',[V(p)-F*.044 for p in points],.074,teal)
        braid('Branch',points,.047,aqua)
        note(mark,.748,white)
    frame('meeting_branch',(-.198,4.139,3.229),cue='tree',value='shared',effect='reveal')
    signal([(-3.119,0,.28),(-2.067,0,.879),(-1.487,0,.933),(-.734,0,.603)],(-1.796,-.092,.655))
    frame('north_branch',(0,4.134,3.13),cue='tree',value='solo',effect='reveal')
    signal([(0,0,1.384),(.641,0,1.037),(.757,0,.673),(.54,0,.273)],(.854,-.082,.661))
    frame('echo_shutter',(-2.254,3.295,2.329),cue='filed',value='true',effect='turn',by=1.508)
    line('Stage spar',(.023,0,.03),(-.491,0,.452),.038,gold)
    frame('duplicate',(-2.338,3.105,2.593),cue='filed',value='true',effect='retire')
    note((-.144,0,0),1.032,glint)
    frame('finale',(-2.261,3.15,2.131),cue='filed',value='true',effect='reveal')
    floret(zero,.289,jade)
    for x,y,z in [(-6.897,1.231,2.054),(-4.524,3.683,2.959),(.081,1.213,3.07),
                  (4.857,1.152,1.741),(7.834,2.234,2.528)]:
        light('Footlights',(x,y,z),.72)


if name=='W16':
    concert()
    assert used==set(mounts),set(mounts)-used
    save()
