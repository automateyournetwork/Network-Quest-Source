# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Atlas sets one ear toward Gary and seesaws the two fingerposts out
of the way of his open field book. Long face, short sleeves, low knees."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='atlas-the-antlered-moose'
start(slug,4.03,(0,0,1.85))
root=subject(slug,'Consult the leaf',{'W01':['opened','true']},
             'Lean over the newly opened letter. Splay both signs to clear the arch. '
             'The leaf remains blank. No change to a routing table is implied.')
chestnut=col('Russet','a44224')
fox=col('Autumn sun','d66931')
umber=col('Winter coat','632a27')
clove=col('Cloven hoof','301c25')
heel=col('Horn edge','644246')
sand=col('Muzzle','f1985e')
oat=col('Oatmeal','ffdaa2')
fur=col('Guard hairs','81392b')
cheek=col('Ear velvet','e88375')
pearl=col('Ivory','fff1c6',glow=.14)
iris=col('Blue spruce','267f86',.23,.09)
ink=col('Sepia','281525')
spark=col('Glint','fff9e7',glow=1.1)
navy=col('Twill','0e3643')
teal=col('Faded teal','127275')
jade=col('Hem','42bc9d')
ruby=col('Raspberry','bc2739')
red=col('Silk','ef5341')
brass=col('Brass','d57426',.5)
gold=col('Gilt','ffcc55',.58,.1)
binding=col('Oxblood binding','702135')
horn=col('Old maple','ac5b32')
maple=col('Cut maple','efac55')
bark=col('Stained edge','6f3526')

# Hips shifted left under his map, right hoof turned toward the road.
for s in sides:
    x=s*.325-.072
    y=.104-s*.126
    loft('Shank',[(.163,x,y,.177,.17),(.332,x,y,.149,.152),
         (.482,x+.052,y-.025,.147,.144),(.562,x+.072,y-.043,.174,.18),
         (.708,x+.032,y,.154,.151),(.978,x-.056*s,y+.029,.226,.231)],chestnut,12)
    for j in sides:
        a=x+j*.107
        loft('Split horn',[(0,a,y-.093,.095,.211),(.046,a+j*.008,y-.092,.105,.234),
             (.126,a+.015*j,y-.09,.102,.229),(.224,a,y-.028,.085,.156),
             (.258,a,y,.076,.145)],clove,12,.76)
        cord('Hoof shine',[(a-j*.018,y-.317,.046),(a+j*.054,y-.311,.092),
             (a+j*.054,y-.291,.155)],(.008,.029,.006),heel,6,5)
    loft('Gaiter',[(.204,x,y,.187,.181),(.335,x+.009,y,.171,.164),(.42,x+.02,y,.173,.176)],umber,11)
    arc('Gaiter welt',(x+.014,y,.352),.17,.024,brass,n=14)
    block('Strap clasp',(x+.027,y-.171,.328),(.089,.042,.086),gold,.014)
loft('Coat skirts',[(.681,-.103,.067,.392,.286),(.709,-.128,.076,.478,.323),
     (.818,-.112,.082,.524,.331),(1.198,-.079,.089,.463,.346),
     (1.458,.01,.071,.554,.405),(1.61,.013,.045,.42,.344),(1.728,.068,.081,.283,.318)],teal,19)
for z,xx,r,h,c in [(.736,-.12,.489,.314,navy),(.803,-.116,.518,.333,jade),(.901,-.116,.509,.345,umber)]:
    arc('Bound coat edge',(xx,.071,z),r,.034,c,n=27,h=h)
for s in sides:
    cord('Lapels',[(s*.367,.066,1.659),(s*.311,-.329,1.552),(.04,-.356,1.193)],
         (.097,.116,.044),navy)
ball('Field case',(-.604,.012,.92),(.282,.266,.297),umber,11)
block('Pouch',(-.622,-.102,.9),(.438,.293,.413),horn,.056)
block('Pouch flap',(-.622,-.263,1),(.422,.067,.215),bark,.027)
ball('Stud',(-.622,-.307,.921),.049,gold,8)
for j in range(2):
    p=V((-.763-j*.121,.213,1.312+j*.12))
    a=V((-.244,0,.97))
    barrel('Survey scroll',p,.091,.697,pearl,a,11)
    barrel('Tied with string',p,.103,.062,ruby,a,10)
    barrel('Hollow',p+a*.352,.056,.021,umber,a,10)
# Scarf pressed into the coat, loose end blown back over one shoulder.
plume('Flying scarf',[(-.196,.181,1.661),(-.601,.193,1.415),(-1.002,.233,1.561),(-1.116,.208,1.245)],
      [.108,.177,.108,.07],.64,ruby)
for i in range(4):
    cord('Fringe',[(-1.09+i*.032,.205,1.289),(-1.116+i*.032,.204,1.22),(-1.151+i*.032,.21,1.152)],.013,gold,n=5)
for i in range(3):
    arc('Scarf fold',(.033,.025,1.532+i*.075),.498-i*.038,.081,[ruby,red,ruby][i],n=27,h=.408-i*.019)
ball('Knot',(-.312,-.317,1.566),(.163,.127,.144),red)
for s in sides:
    p=V((s*.453,-.021,1.366))
    ball('Sewn sleeve',p,(.249,.252,.323),navy,13,(0,-s*.286,0))
    cord('Bent elbow',[p,(s*.762,-.016,1.091),(s*.713,-.236,.954),
         (s*.59+.06,-.37,1.074)],(.209,.228,.146,.131),chestnut,sides=10)
    barrel('Cuff',(s*.654,-.306,1.01),.187,.139,teal,(-s*.24,-.75,.38),13)
    barrel('Piping',(s*.643,-.345,1.035),.192,.034,gold,(-s*.24,-.75,.38),13)
book=joint('folio',(.1,-.392,.994))
action(book,(5,(5,4,0)),(13,(-9,-6,1),(.024,-.017,.096)),(19,(-6,-5,1),(.014,-.01,.074)))
for s in sides:
    p=V((s*.336+.08,-.492,1.176))
    rot=(-.33,.084*s,.226*s)
    block('Field book',p,(.705,.104,.606),binding,.029,rot)
    block('Page block',p+F*.063,(.641,.064,.54),maple,.02,rot)
    block('Blank leaf',p+F*.108,(.623,.018,.51),pearl,.008,rot)
    for j in (-1,1):
        ball('Binding tack',p+X*(s*.296)+Z*(j*.273)-Y*.014,.029,gold,7)
    for k in range(2):
        ball('Scalloped thumb',(s*.641+.082,-.575+k*.01,1.088+.104*k),
             (.137,.097,.081),clove,10,(0,-.27*s,0))
cord('Oxblood spine',[(.08,-.527,.887),(.08,-.616,1.207),(.08,-.461,1.535)],.029,binding)
# An unfinished climb on the old leaf. Leave the facing page untouched.
p=V((-.248,-.622,1.224))
a=V((.98,-.226,.079))
b=V((-.067,.344,.935))
def mark(x,z): return p+a*x+b*z
for i in range(10):
    t=i/9
    v=mark(-.094+.136*t+.065*sin(t*tau*1.4),-.166+.202*t)
    ball('Broken route',v,.013,teal,8)
for j in (0,1):
    u=.02+j*.129
    cord('Ridgeline',[mark(u-.154,.086-j*.05),mark(u-.021,.203-j*.045),
          mark(u+.061,.023-j*.036)],.013,brass,8)
    ball('Summit',mark(u-.042,.127-j*.034),.018,ruby,9)
v=mark(.174,-.108)
arc('Compass bezel',v,.065,.012,brass,u=a,v=b,n=21)
for i in range(8):
    t=tau*(i/8)
    line('Rose',v,v+(b*cos(t)+a*sin(t))*(.057 if i%2 else .093),.014,
         ruby if i%2 else teal,n=6,end=.004)
ball('Pivot',v-Y*.014,.016,gold,8)
line('Ribbon',(.421,-.491,1.18),(.466,-.543,.786),.031,ruby,5)
# Square dewlap, broad hanging muzzle, short ears with soft curled tips.
neck=joint('neck',(.024,.035,1.643))
action(neck,(5,(-3,-3,0)),(13,(5,4,5),(.026,0,-.042)),(19,(4,3,3),(.02,0,-.038)))
ball('Neck',(.053,.14,1.818),(.358,.381,.531),umber,16)
for s in sides:
    p=V((.101+.345*s,.184,2.454))
    loft('Cheek ruff',[(1.922,p.x+.116*s,.079,.052,.081),(2.144,p.x+.08*s,.084,.18,.264),
        (2.316,p.x+.073*s,.087,.183,.298),(2.526,p.x,.131,.158,.232)],fox,11)
    for j in range(3):
        x=.114+s*(.403+.068*j)
        plume('Autumn lock',[(x-.04*s,-.016,2.456-.119*j),
              (x+.163*s,-.052,2.349-.119*j),(x+.177*s,-.111,2.251-.119*j)],
               [.077,.125,.01],.65,[umber,chestnut,fox][j],7,7)
    q=[p,(.104+s*.777,.175,2.490),(.117+s*.822,.254,2.739),(.07+s*.996,.283,2.676)]
    plume('Ear leaf',q,[.075,.293,.179,.009],.65,chestnut)
    plume('Inner ear',[V(a)-Y*.096 for a in q],[.03,.18,.118,.008],.54,cheek)
loft('Bridge',[(1.962,.158,-.046,.327,.262),(2.049,.161,.032,.45,.384),
     (2.245,.119,.077,.49,.459),(2.473,.071,.097,.531,.447),
     (2.662,.048,.108,.453,.408),(2.79,.026,.141,.337,.333),(2.845,.043,.187,.14,.177)],chestnut,22)
for s in sides:
    ball('Brow mask',(.105+s*.247,-.235,2.504),(.264,.137,.236),fox,14)
    eye((.104+s*.228,-.337,2.5-s*.022),.18,pearl,iris,ink,spark,.121,20)
    cord('Lid',[(.103+s*.052,-.398,2.557),(.099+s*.216,-.468,2.807),
         (.105+s*.408,-.373,2.559)],(.011,.038,.013),umber,11,8)
    cord('Brow',[(.117+s*.098,-.409,2.703-s*.015),(.125+s*.244,-.446,2.859-s*.037),
         (.084+s*.432,-.309,2.69)],(.041,.084,.017),umber,9,7)
plume('Dewlap',[(.116,-.177,2.08),(.171,-.301,1.816),(.304,-.247,1.624)],
      [.196,.227,.01],.71,umber)
loft('Lower lip',[(1.887,.166,-.324,.22,.133),(1.972,.167,-.31,.337,.263),(2.111,.211,-.328,.348,.21)],bark,15)
loft('Muzzle',[(1.989,.198,-.394,.337,.193),(2.018,.204,-.385,.413,.258),
     (2.112,.212,-.371,.453,.324),(2.262,.2,-.321,.425,.307),
     (2.332,.169,-.26,.314,.247),(2.384,.124,-.183,.182,.174)],sand,20,.73)
for s in sides:
    p=V((.218+s*.232,-.626,2.219))
    ball('Nose rim',p,(.105,.069,.094),chestnut,11,(-.42,.27*s,0))
    ball('Nostril',p+F*.036,(.071,.056,.077),ink,11,(-.45,.3*s,0))
    for j in range(3):
        ball('Freckle',(.187+s*(.306+.035*j),-.652+j*.028,2.129+.022*(j%2)),.018,fox,6)
cord('Wry smile',[(-.127,-.609,2.099),(.054,-.731,1.973),(.284,-.739,1.969),(.579,-.594,2.092)],
     (.007,.017,.026,.014),ink,n=15)
for s in sides:
    ball('Smile dimple',(.226+s*.35,-.603,2.09),(.035,.013,.032),chestnut,9)
    cord('Cheek stroke',[(.221+s*.249,-.679,2.127),(.218+s*.329,-.662,2.156),
         (.218+s*.391,-.565,2.139)],(.008,.021,.006),oat)
    cord('Ruff edge',[(.157+s*.365,-.296,2.41),(.134+s*.499,-.225,2.334),
         (.139+s*.481,-.252,2.209)],(.022,.067,.012),sand,n=10,sides=9)
    arc('Iris gold catch',V((.104+s*.228,-.337,2.5-s*.022)) + F*.127+X*.022,.117,
        .008,gold,pi*1.17,pi*1.8,X,U,14,h=.14)
# Two broad beams carry unequal, individually hinged signboards.
for s in sides:
    select(neck)
    x=.04+.291*s
    z=2.666-s*.043
    q=V((x,.252,z))
    cord('Pedicle',[q-Z*.085,q+Z*.246,q+X*(.368*s)+Z*.312],
         (.139,.102,.097),horn,n=9,sides=10)
    arc('Ferrule',q+Z*.128,.11,.031,gold,n=13)
    end=z+.33
    sweep('Palm',[(x+.122*s,.249,z+.209),(x+.381*s,.233,end-.067),
          (x+.69*s,.189,end+.008),(x+.92*s,.169,end+.24),(x+1.055*s,.14,end+.612)],
          [.099,.148,.142,.114,.016],maple,10)
    for k in range(3):
        r=V((x+s*(.515+.125*k),.171,end+.066))
        cord('Palm striation',[r,r+X*(.274*s)+Z*.112,r+X*(.256*s)+Z*.305],
             (.017,.035,.011),horn,n=8)
    for i in range(3):
        a=x+s*(.337+i*.225)
        h=.394+.057*i
        b=end-.042+.081*i
        cord('Tine',[(a,.208,b),(a+s*.083,.204,b+.162),(a+s*.159,.156,b+h-.101),
            (a+s*.101,.137,b+h)],(.12,.095,.093,.004),maple,8,9)
    hub=joint('fingerpost_'+('east' if s>0 else 'west'),(x+s*.461,.118,end+.153),neck)
    action(hub,(5,(0,6,0)),(14,(0,-18,0)),(19,(0,-14,0)))
    def sign(shape,y,d,c,b=0):
        plaque('Fingerboard',[(x+s*a,end+.094+k+.078*a) for a,k in shape],y,d,c,b)
    sign([(.107,-.118),(.878,-.117),(.889,-.212),(1.193,0),(.889,.223),
          (.882,.117),(.105,.116)],.07,.127,bark,.029)
    sign([(.112,-.081),(.929,-.074),(.934,-.141),(1.125,0),(.937,.158),
          (.93,.081),(.11,.085)],-.012,.055,gold,.017)
    sign([(.187,-.042),(.932,-.044),(.942,-.087),(1.043,0),(.942,.084),
          (.936,.044),(.183,.044)],-.061,.03,teal if s>0 else ruby)
    p=V((x+s*.454,-.107,end+.126))
    barrel('Hinge pin',p,.102,.057,brass,-Y,12)
    arc('Pin gutter',p-Y*.035,.091,.009,bark,u=X,v=Z,n=15)
    ball('Gilt bolt',p-Y*.054,.06,gold,9)
select(neck)
for k in range(4):
    x=-.186+k*.109
    plume('Forelock',[(x,.072,2.687),(x-.132,-.022,2.838),(x+.011,-.167,2.927),
          (x+.101,-.254,2.851)],[.096,.118,.071,.007],1,fox if k%2 else fur,8,8)
save()
