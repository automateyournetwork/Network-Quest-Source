# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Border Guardian Phoenix. Vertical landing, a forked train and three
curved blades. The left talon settles over the border seal, not the route."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='border-guardian-phoenix'
start(slug,3.88,(0,-.03,1.49),23)
root=subject(slug,'Rise at the border',{'W13':['reset','true'],'W14':['settled','true']},
    'Open the folded wing fans when the rejected OPEN and reset are shown in the Bazaar. '
    'In Parliament salute only the completed origin comparison. Neither pose promises delivery.')
night=col('Midnight','191643')
indigo=col('Indigo','342582')
violet=col('Periwinkle','6451b9')
ultra=col('Lapis','3246ad')
sky=col('Water silk','138fc6')
azure=col('Ice blue','5de3fa',glow=.167)
green=col('Peacock','157791')
ice=col('Rime','c9fcff',glow=.23)
snow=col('Train','fff9ef',glow=.14)
gold=col('Old gold','ffbc35',.44,.14)
bronze=col('Claws','c66627',.31)
saffron=col('Orpiment','ff9222',.14)
shell=col('Pearl','ffecaf',glow=.19)
cherry=col('Carmine','c32558')
flame=col('Flame','ff673b',glow=.075)
blush=col('Tea rose','f59c99')
garnet=col('Garnet','87253e')
ink=col('Violet black','160f2c')
spark=col('White heat','fff9dd',glow=1.2)
# Low folded tail. Each train consists of two broad crescent feathers
# curled up off the rim, with an iridescent tip and stitch.
for s in sides:
    tail=joint('train_'+('port' if s<0 else 'starboard'),(s*.21,.306,.726))
    action(tail,(6,(3,-s*4,0)),(17,(-4,-s*13,0)),(23,(-3,-s*7,0)))
    for i in range(2):
        pts=[(s*.121,.334,.761),(s*.358,.308,.043),
             (s*(1.167-.135*i),.108,.052+.131*i),
             (s*(1.513-.215*i),.033,.351+i*.178)]
        plume('Forked white train',pts,[.105,.226-.049*i,.127,.004],.61,snow if i==0 else ice,16,9)
        cord('Feather seam',[V(a)-Y*.082 for a in pts],(.024,.021,.009,.003),sky,16)
        q=V(pts[3])
        plume('Teardrop',[(q.x-s*.266,-.054,q.z-.187),(q.x-s*.091,-.054,q.z-.09),q],
              [.003,.097,.003],.53,azure if i==0 else snow,8)
    select(root)
    # Short amber legs, overlapping scale guards, curled black talon tips.
    a=V((s*.219,-.104,.449))
    b=V((s*.291,-.202,.133))
    line('Shank',a,b,.084,bronze,10,.063)
    for k in range(4):
        barrel('Tarsal scale',a.lerp(b,.291+k*.171),.099-k*.006,.046,
               gold if k%2 else saffron,b-a,11)
    for j in range(3):
        x=b.x+s*(j-1)*.128
        y=b.y-.144-.061*(j==1)
        pad=V((x,y,.071))
        cord('Toe',[b,pad+Z*.06,pad],(.057,.079,.046),gold,7,8)
        cord('Hooked nail',[pad,pad-Y*.074,pad+V((.011*s,-.089,-.071))],(.045,.037,.002),night,8,7)
    barrel('Footpad',(b.x,b.y-.084,.026),.104,.052,bronze,n=10)
p=V((-.268,-.351,.026))
barrel('Border seal',p,.213,.043,garnet,n=22)
arc('Stamped edge',p,.201,.021,gold,n=20)
# Breast and throat rise together, with the leg overlaps kept continuous.
body=joint('rise',(0,-.051,.393))
action(body,(5,(4,1,0),(0,0,-.071)),(15,(-3,-2,-3),(0,0,.102)),
       (23,(-1,-1,-2),(0,0,.065)))
for s in sides:
    wing=joint('wing_'+('west' if s<0 else 'east'),(s*.337,.082,1.188),body)
    action(wing,(5,(0,s*3,0)),(15,(4,-s*24,0)),(23,(2,-s*17,0)))
    # Flight feathers radiate from a real elbow through wrist to tips.
    # Their swept edges change from broad fan to long, trailing points.
    cord('Leading edge',[(s*.38,.186,1.046),(s*.758,.194,1.655),
         (s*1.113,.225,1.318),(s*1.391,.249,1.878)],
         (.169,.183,.13,.021),indigo,n=16,sides=11)
    for j in range(8):
        x=1.714-.017*j-.011*j*j
        h=2.276-.237*j+.012*s
        z=1.239-.066*j
        y=.283-.024*j
        pts=[(s*.311,y,z),(s*(.772+.052*j),y+.032,z+.033-.107*j),
             (s*(x-.126),y+.081,h-.635+.038*j),(s*x,y,h)]
        plume('Primary '+str(j+1),pts,[.174,.252,.15,.012],.551,
              [indigo,night,ultra,indigo,ultra,violet,indigo,night][j],13,9)
        points=list(curve(pts,13))
        vane=[v-Y*(.112-.008*i) for i,v in enumerate(points[4:])]
        plume('Fire through silk',vane[::2],[.018,.126,.086,.004],.39,
              [gold,flame,blush,azure,sky,azure,violet,sky][j],9,7)
        cord('Gilt rachis',[V(p)-Y*.116 for p in pts],(.031,.027,.014,.004),gold if j<3 else sky,11,5)
        if j<5:
            a=points[8]-Y*.104
            b=points[10]-Y*.089
            plume('Feather eye',[a,(a+b)*.5,b],[.004,.072,.007],.64,shell if j<3 else ice,7,7)
    for j in range(5):
        p=V((s*(.533+.151*j),.004,1.213+.093*j))
        q=p+V((s*(.16+.04*j),.021,-.294+j*.011))
        plume('Coverts',[p-Z*.357,p+Z*.189,q], [.035,.311,.018],.72,
              [violet,ultra,sky,azure,flame][j],11,8)
        cord('Flight stitch',[p-Z*.31-Y*.085,p+Z*.074-Y*.109,q-Y*.059],
             (.009,.036,.005),shell,10,5)
    # Raised wrist, curled like a shield.
    cord('Shield rim',[(s*.42,-.03,1.299),(s*.669,-.003,1.683),
         (s*1.072,.009,1.36),(s*1.216,.106,1.674)],(.056,.078,.041,.008),saffron,13,8)
    for j in range(4):
        a=V((s*(.59+.115*j),-.055,1.467+.037*sin(j*2)))
        ball('Gold stitch',a,.039,gold,8)
select(body)
loft('Pear breast',[(.325,0,.028,.174,.155),(.491,0,.051,.339,.256),
     (.762,0,.011,.487,.413),(1.049,0,0,.54,.444),
     (1.268,0,.014,.508,.387),(1.469,-.012,.071,.324,.334),
     (1.794,-.061,.047,.26,.284)],indigo,22)
ball('Tide bib',(-.019,-.259,1.033),(.372,.223,.589),ultra,17)
for j in range(3):
    for s in sides:
        p=V((-.029+s*(.198+.027*j),-.353-.038*j,.902+.146*j))
        plume('Breast scallop',[p,(0,-.531,p.z-.093),(-.035,-.476,p.z-.249)],
              [.049,.155,.012],.576,[violet,sky,azure][j],9,8)
for s in sides:
    for j in range(4):
        a=V((s*(.129+j*.062),-.391+.033*j,1.638))
        b=V((s*(.311+j*.086),-.356+.048*j,1.156+.077*j))
        plume('Fiery collar',[a,(s*(.068+.107*j),-.477+.063*j,1.301),b],
              [.105,.176,.012],.695,[cherry,flame,saffron,shell][j],12,9)
        cord('Folded silk',[a-Y*.078,(s*(.068+.108*j),-.542+.044*j,1.301),b-Y*.013],
             (.018,.03,.004),gold,n=11)
p=V((-.048,-.493,1.17))
barrel('Gorget',p,.161,.061,gold,F,12)
barrel('Enamel',p+F*.024,.131,.049,cherry,F,12)
for j in range(4):
    t=j*pi/2
    line('Compass',p+F*.059,p+F*.059+(X*sin(t)+U*cos(t))*.113,.039,shell,5,.005)
head=joint('watch',(-.052,0,1.674),body)
action(head,(6,(3,-4,3)),(16,(-3,6,-7)),(23,(0,3,-4)))
p=V((-.054,-.086,1.929))
ball('Crown',p,(.583,.477,.518),indigo,23)
ball('Cheeks',p-Z*.097-Y*.061,(.564,.413,.354),violet,19)
for s in sides:
    for j in range(3):
        x=-.048+s*(.336+.027*j)
        pts=[(x,-.303,1.95-j*.068),
             (-.043+s*(.586+.063*j),-.254,1.705-j*.072),
             (-.023+s*(.786-.05*j),-.109,1.991-j*.138)]
        plume('Cheek feather',pts,[.097,.159,.012],.733,[sky,azure,ice][j],12,8)
    q=V((-.079+s*.239,-.447,2.038))
    ball('Eye shield',q+Y*.031,(.269,.133,.241),night,17,(-.374,0,0))
    eye(q,.177,shell,saffron,ink,spark,-.147,17)
    pts=[(-.076+s*.075,-.556,2.184),(-.072+s*.326,-.523,2.282),
         (-.058+s*.53,-.345,2.144),(-.055+s*.696,-.188,2.454)]
    plume('White eyebrow',pts,[.032,.142,.075,.006],.625,snow,13,9)
    cord('Burnished eyebrow',[V(v)+Z*.042-Y*.042 for v in pts],(.016,.04,.015,.003),gold,n=14)
    cord('Lower eyelid',[q-X*s*.106-U*.171+F*.032,q+X*s*.074-U*.246+F*.065,
         q+X*s*.226-U*.043],(.011,.037,.009),sky,n=9)
# Three swept-forward hooks, staggered so all returned appearances read.
for j in (-1,1,0):
    dx=j*.241-.068
    h=2.855-.137*abs(j)
    pts=[(dx*.681,.012,2.268),(dx+.176*j,.218,h-.053),
         (dx+.16*j,-.078,h+.214),(dx+.099*j,-.253,h-.093)]
    plume('Hooked crest',pts,[.049,.181,.091,.009],.78,flame if j==0 else sky,15,10)
    cord('Gilt crest keel',[V(v)-Y*.083-X*.024 for v in pts],(.032,.061,.031,.007),
         gold if j==0 else ice,17,7)
    ball('Crest pearl',V(pts[3])-Y*.052,.042,shell,9)
# Upper and lower beak are separately rounded solids.
ball('Lower beak',(-.086,-.576,1.784),(.139,.152,.079),bronze,12)
ball('Seam',(-.096,-.619,1.822),(.146,.109,.049),night,14)
cord('Bill',[(-.082,-.435,1.895),(-.086,-.633,1.928),
     (-.155,-.811,1.913),(-.174,-.79,1.731)],(.152,.192,.082,.015),saffron,n=16,sides=14)
cord('Beak shine',[(-.094,-.571,2.02),(-.108,-.698,2.043),
     (-.192,-.832,1.914),(-.167,-.805,1.784)],(.009,.043,.017,.003),gold,n=14)
for s in sides:
    ball('Nostril',(-.136+s*.086,-.729,1.943),(.02,.022,.024),garnet,8)
save()
