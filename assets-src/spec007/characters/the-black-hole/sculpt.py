# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Black Hole. A night sky in velvet, with a throwline and a single
paper boat. His other hand stays out of the way of the Keeper medal."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='the-black-hole'
start(slug,3.03,(0,-.025,1.253))
root=subject(slug,'Shelter the boat',{'W06':['phase','proven']},
    'Only after the field test, lift the discarded boat and point away with the free hand. '
    'The inhabited subnet takes a more specific road. The keeper cannot restore the missing route.')
plum=col('Velvet','241b3a')
dusk=col('Dusk','18142f')
shadow=col('Midnight','0d0e27')
abyss=col('Deep well','040314')
ink=col('Lacquer','130d23',.13)
violet=col('Violet','625da3')
lilac=col('Moonshadow','b0a4de')
sky=col('Sea glass','61d8e3',glow=.104)
blush=col('Peach velvet','e07584')
teal=col('Green glass','146486')
ice=col('Periwinkle','bfeafa',glow=.175)
silver=col('Pearlescence','fff2bf',.22,.24)
white=col('Milk','fffbf4',glow=.146)
spark=col('Starlight','ffffed',glow=1.34)
bronze=col('Worked bronze','b15a42',.43)
gold=col('Gilt','ffb63e',.54,.14)
red=col('Poppy ribbon','dc4034')
umber=col('Garnet','722540')
blue=col('Ink','266d87')
jade=col('Seafoam','4ec7ae')
paper=col('Vellum','ffe4a5')
page=col('Fold','e9994a')
# Feet, pearl toes and the scalloped cuff.
for s in sides:
    x=.487*s
    y=-.101+s*.059
    loft('Pearl boot',[(0,x,y-.061,.198,.231),(.056,x,y-.089,.229,.337),
         (.146,x,y-.123,.259,.337),(.279,x,y-.045,.208,.242),
         (.358,x,y-.018,.166,.183)],silver,17)
    for i in range(3):
        a=x+s*(i-1)*.136
        ball('Pearl toe',(a,y-.351-.034*(i==1),.121),(.123,.133,.109),white,12)
        ball('Moon glint',(a-.026,y-.461-.032*(i==1),.164),.028,spark,8)
    arc('Anklet',(x,y,.255),.205,.035,gold,n=18)
    for j in range(6):
        t=(j-2.5)*.44
        ball('Glass bead',(x+.212*sin(t),y-.224*cos(t),.242),.044,jade,8)
# Slightly flattened at the bottom where his weight rests. Darker at
# the mouth, indigo in the nap of the cheeks and bright at the rim.
body=joint('velvet',(0,.058,.351))
action(body,(5,(-1.6,0,0),(0,0,-.022)),(13,(1.8,3,-2),(0,.005,.055)),
       (19,(.8,1.7,-1),(0,0,.027)))
p=V((0,.004,1.306))
ball('Velvet sphere',p,(1.127,.737,1.113),plum,38)
# A narrow constellation follows the silhouette around the hood.
for s in sides:
    for j in range(11):
        t=-.29+j*.14
        x=s*1.052*cos(t)
        z=1.285+1.1*sin(t)
        y=-.163+.058*sin(t)
        r=.018+.013*(j%3==0)
        ball('Dust',(x,y,z),r,[violet,lilac,ice][j%3],8)
        if j in [2,8]:
            for a in (X,Z):
                line('Star ray',V((x,y,z))-a*.055,V((x,y,z))+a*.055,.01,lilac,5)
    # Waterline highlights, a pale rim behind each of the enormous eyes.
    q=V((s*.431,-.511,1.752))
    rot=(-.41,0,0)
    ball('Soft socket',q+Y*.034,(.452,.263,.503),dusk,23,rot)
    arc('Padded seam',q+F*.078,.417,.036,violet,.055,pi-.053,X,U,21,h=.465)
    eye(q+F*.026,.397,white,teal,ink,spark,-s*.098,23)
    pupil=q+F*.379-X*(s*.037)
    arc('Iris caustic',pupil,.242,.015,sky,3.641,5.669,X,U,19,h=.281)
    arc('Wet reflection',pupil+F*.009,.182,.014,ice,3.952,4.667,X,U,11,h=.211)
    ball('Reflected moon',pupil+X*.055+U*.129+F*.025,(.042,.027,.037),spark,9,rot)
    # Small tufts along the outside edge, like a seal's whiskers.
    for j in range(3):
        a=p+X*(s*(.862+.052*j))+V((0,-.497+.079*j,.093+.028*j))
        ball('Stitch',a,(.026,.027,.031),ice if j==1 else violet,9)
    ball('Blushing cheek',(s*.757,-.519,1.298),(.168,.063,.086),umber,13,rot)
    ball('Top blush',(s*.767,-.553,1.311),(.134,.038,.051),blush,12,rot)
    for j in range(3):
        x=s*(.678+j*.046)
        line('Blush stitch',(x,-.592,1.288),(x+s*.029,-.594,1.335),.008,paper,5)
    brow=joint('brow_'+('west' if s<0 else 'east'),(s*.444,-.39,2.178),body)
    action(brow,(6,(0,-s*4,0)),(13,(0,s*28,0),(0,-.013,.051)),
           (19,(0,s*19,0),(0,-.007,.033)))
    cord('Appeal',[(s*.233,-.407,2.216),(s*.282,-.354,2.369),
         (s*.521,-.263,2.302),(s*.684,-.221,2.139)],(.042,.079,.061,.016),violet,17,10)
    cord('Light on brow',[(s*.263,-.427,2.257),(s*.324,-.39,2.356),
         (s*.513,-.343,2.28),(s*.592,-.289,2.215)],(.017,.037,.019,.004),ice,n=14)
    select(body)

# Hollow crescent, built as a curved hollow dish with a silver lip.
vertices=[]
def lip(t,lower):
    x=.398*t
    return V((x,-.784+.082*t*t,1.262-(.213 if lower else .043)*(1-t*t)))
for i in range(29):
    t=(i-14)/14*.999
    top=lip(t,False)
    low=lip(t,True)
    vertices+=[top,top.lerp(low,.6)+Y*.019,low,low+Y*.073,top+Y*.073]
mesh('Empty crescent',vertices,m.panels(5,29),abyss,smooth=True)
for lower in (True,False):
    sweep('Crescent lip',[lip((i-15)/15,lower) for i in range(31)],
          [.009+(.014 if lower else .009)*sin(pi*i/30) for i in range(31)],
          ice if lower else violet,8)

# Rope and a float on the right hip. Nothing occupies the badge's centre.
for j in range(2):
    cord('Braided throwline',[(-.827,-.391,1.026),(-.438,-.819,.363+j*.076),
         (.539,-.929,.374+j*.06),(.873,-.431,1.108)],.03,silver if j else bronze,n=34,sides=8)
p=V((0,-.724,.693))
arc('Life ring',p,.172,.041,red,u=X,v=U,n=32)
for i in range(4):
    t=pi*.5*i
    arc('Ring binding',p,.172,.044,white,t+.114,t+.452,X,U,6)
for s in sides:
    p=V((s*.875,-.164,1.162))
    arm=joint('arm_'+('port' if s<0 else 'starboard'),p,body)
    if s<0:
        action(arm,(6,(2,-9,0)),(13,(-12,14,-4),(.063,0,.12)),(19,(-8,9,-3),(.016,0,.092)))
    else:
        action(arm,(5,(0,7,0)),(13,(12,-66,0),(-.058,.046,.148)),(19,(8,-51,0),(-.041,.024,.121)))
    # Curving arm with cuff, thumb and three little folded fingers.
    cord('Soft arm',[p,(s*1.225,-.048,1.119),(s*1.274,-.334,.863),(s*1.055,-.59,1.039)],
         (.159,.193,.155,.149),dusk,n=15,sides=12)
    a=V((s*1.099,-.505,.964))
    b=V((-s*.29,-.78,.557)).normalized()
    barrel('Cuff',a,.166,.164,blue,b,16)
    for j in sides:
        barrel('Mercy braid',a+j*b*.063,.171,.029,gold,b,14)
    q=V((s*1.042,-.631,1.042))
    ball('Palm',q,(.204,.149,.156),violet,16)
    for i in range(3):
        x=s*(.918+i*.114)
        ball('Finger',(x,-.702,1.079+.016*(i%2)),(.083,.088,.112),lilac,13,(-.431,s*.079,0))
        arc('Nail edge',(x,-.783,1.095),.046,.009,ice,3.247,5.973,X,U,9,h=.026)
    ball('Thumb',(s*1.227,-.603,1.109),(.109,.118,.114),violet,13)
    if s>0:
        plume('Pointing finger',[(1.253,-.612,1.124),(1.308,-.599,1.241),
             (1.269,-.581,1.374),(1.183,-.602,1.436)],
             [.082,.128,.078,.027],.87,lilac,n=11,sides=9)
        ball('Nail',(1.191,-.632,1.4),(.058,.061,.072),ice,10)
    else:
        boat=joint('boat',(-1.028,-.638,1.14),arm)
        action(boat,(7,(0,14,0)),(13,(0,-7,0)),(19,(0,-11,0)))
        # A single folded keepsake. Its aft pocket and prow meet at the keel.
        for j in sides:
            points=[(-1.38,1.361),(-1.028,1.242),(-.716,1.362),
                    (-.879,1.141),(-1.222,1.141)]
            plaque('Paper hull',points,-.655+j*.079,.023,page if j>0 else paper,.009)
            plaque('Crease',[(-1.051,1.244),(-.738,1.349),(-.883,1.152)],
                   -.666+j*.083,.019,white)
        plaque('Paper cabin',[(-1.194,1.22),(-1.048,1.498),(-.863,1.217)],-.658,.102,red,.012)
        plaque('Sail',[(-1.041,1.485),(-1.032,1.263),(-.891,1.241)],-.719,.014,paper)
        for j in sides:
            line('Gunwale',(-1.044,-.765,1.254),(-1.044+j*.317,-.765,1.349),.011,bronze,6)
save()
