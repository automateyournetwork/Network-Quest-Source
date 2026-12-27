# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Count Downula hangs by his heels from his own brass rod. The floor of the
mount is the tip of his ears, so read every height from the crown upward."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='count-downula'
start(slug,2.62,(0,0,1.2))
root=subject(slug,'Snuff one candle',{'W01':['sent','true']},
             'After the letter leaves, lower the snuffer over one flame of the crown. '
             'One router took one from the TTL. Seven other candles say nothing about later hops.')
claret=col('Claret','8f2348')
wine=col('Folded claret','6b1838')
damson=col('Damson fur','4d2150')
plum=col('Plum shadow','2f1538')
rose=col('Wing silk','d4576f')
blush=col('Peach mask','f3b08c')
cream=col('Ruff','fff0cf',glow=.08)
pearl=col('Porcelain','fff8e8',glow=.14)
amber=col('Amber iris','d9822b',.2,.1)
ink=col('Lacquer','1c0f1e',.1)
spark=col('Glint','fffbe9',glow=1.2)
brass=col('Brass','cf7b2c',.5)
gold=col('Gilt','ffca57',.55,.12)
iron=col('Snuffer steel','5b6f7c',.45)
wax=col('Tallow','fff0c4',glow=.12)
fire=col('Flame','ffb23a',glow=1.25)
heart=col('Flame heart','fff3b0',glow=1.5)
beet=col('Beetroot','a3174f')
leaf=col('Beet leaf','4f9a4a')
stalk=col('Beet stalk','e0486a')
wicker=col('Wicker','c98a4b')
osier=col('Osier','8d5528')
satin=col('Teal satin','1b7f7f')

# The rod and moon hook reach the branch and the spar. The body keeps
# the smaller room of the Postern below its crossbar.
line('Hanging rod',(0,0,1.5),(0,0,2.16),.021,brass,8)
for z in (1.62,1.86,2.1):
    ball('Rod knop',(0,0,z),(.043,.043,.03),gold,9)
arc('Moon hook',(0,0,2.273),.111,.024,gold,-pi*.5,pi*.78,X,Z,22)
ball('Hook tip',(-.085,0,2.345),.035,gold,8)
barrel('Trapeze',(0,0,1.49),.03,1.06,osier,X,10)
for s in sides:
    ball('Trapeze cap',(s*.53,0,1.49),.05,gold,10)
    barrel('Trapeze band',(s*.25,0,1.49),.041,.04,brass,X,10)

for s in sides:
    x=.145 if s>0 else -.39
    cord('Shin',[(s*.12,.03,1.28),((s*.12+x)/2,.05,1.4),(x,.02,1.49)],(.075,.06,.05),damson,8,9)
    arc('Stocking garter',((s*.12+x)/2+s*.005,.038,1.39),.066,.016,satin,n=14)
    for j in (-1,0,1):
        cord('Hooked toe',[(x+j*.045,.05,1.49),(x+j*.05,.02,1.565),(x+j*.052,-.07,1.555),(x+j*.052,-.07,1.45)],
             (.03,.034,.026,.007),ink if j else plum,9,7)

# A heavy pear, narrow at the feet and widest at the shoulders.
loft('Pear body',[(1.36,0,.03,.085,.075),(1.3,0,.02,.185,.15),(1.17,0,.01,.3,.19),(1.02,0,0,.385,.21),
     (.9,0,0,.4,.21),(.8,0,0,.33,.205),(.72,0,0,.2,.16)],damson,20)
loft('Pale shirt',[(1.24,0,-.1,.06,.07),(1.12,0,-.135,.12,.09),(.98,0,-.155,.15,.085),(.86,0,-.15,.12,.08)],cream,14)
for z in (1.045,1.12,1.19):
    ball('Beet button',(0,-.243+(z-.96)*.12,z),(.026,.018,.026),beet,8)
for s in sides:
    # Each wing is a curved leaf with three long fingers and a scalloped hem.
    edge=[(s*.07,-.17,1.34),(s*.3,-.13,1.32),(s*.475,-.03,1.14),(s*.55,-.01,.96),(s*.5,-.05,.8),(s*.3,-.16,.78)]
    ball('Wing shoulder',(s*.31,-.02,1.0),(.235,.215,.345),claret,18,(0,-s*.24,0))
    ball('Wing lining',(s*.185,-.11,1.02),(.13,.105,.27),wine,14,(0,-s*.3,0))
    wrist=V((s*.5,-.1,.83))
    for tip,mid,r in [((s*.12,-.13,1.33),(s*.3,-.31,1.12),.021),((s*.24,-.06,1.35),(s*.46,-.27,1.12),.019),
                      ((s*.37,.02,1.28),(s*.6,-.13,1.08),.017)]:
        cord('Wing finger',[wrist,mid,tip],(r*1.3,r,.006),rose,11,7)
    for a,b in [((s*.1,-.17,1.3),(s*.24,-.17,1.32)),((s*.24,-.15,1.31),(s*.36,-.1,1.26))]:
        a,b=V(a),V(b)
        cord('Scalloped hem',[a,(a+b)/2-Z*.075-Y*.03,b],(.012,.02,.012),rose,8,6)
    cord('Forearm',[(s*.27,-.06,.8),(s*.41,-.11,.72),wrist],(.055,.07,.045),claret,9,9)
    ball('Wrist',wrist,(.058,.055,.06),claret,10)

# Evening collar. It frames the upside-down chin and points to the floor.
for s in sides:
    plume('Collar',[(s*.09,-.13,1.0),(s*.35,-.2,.93),(s*.46,-.19,.74),(s*.5,-.15,.55)],
          [.05,.15,.12,.006],.24,wine,12,9)
    plume('Collar lining',[(s*.1,-.17,.975),(s*.33,-.242,.91),(s*.42,-.23,.75),(s*.47,-.18,.59)],
          [.02,.075,.06,.004],.2,claret,12,8)
    plume('Bow',[(s*.015,-.255,.955),(s*.1,-.3,.985),(s*.17,-.275,.955)],[.018,.075,.05],.45,satin,8,8)
ball('Bow knot',(0,-.285,.955),(.034,.03,.034),gold,9)

head=joint('head',(0,-.03,.76))
action(head,(5,(-3,0,0),(0,0,.004)),(12,(5,-7,0),(.012,-.008,.05)),(19,(3,-5,0),(.008,-.006,.042)))
ball('Velvet head',(0,-.085,.5),(.345,.21,.325),damson,24)
for s in sides:
    ball('Peach mask',(s*.135,-.19,.475),(.175,.125,.205),blush,16,(0,s*.2,0))
    eye((s*.142,-.268,.462),.112,pearl,amber,ink,spark,-s*.1,18)
    # Heavy lids close from the floor side.
    cord('Sleepy lid',[(s*.03,-.335,.375),(s*.14,-.42,.315),(s*.262,-.3,.385)],(.012,.036,.01),plum,10,8)
    cord('Raised brow',[(s*.05,-.31,.3),(s*.16,-.345,.235-s*.012),(s*.28,-.235,.32)],(.014,.028,.008),plum,9,7)
    ball('Cheek',(s*.225,-.235,.615),(.075,.05,.05),rose,10)
def ear(s):
    plume('Ear',[(s*.18,-.06,.33),(s*.4,-.11,.28),(s*.44,-.12,.13),(s*.42,-.08,.006)],[.08,.175,.1,.004],.5,damson,11,9)
    plume('Ear silk',[(s*.21,-.115,.31),(s*.395,-.165,.27),(s*.43,-.165,.15),(s*.42,-.115,.05)],[.03,.115,.065,.003],.3,rose,10,8)
ball('Long muzzle',(0,-.265,.605),(.15,.13,.105),blush,16,(.2,0,0))
ball('Nose',(0,-.395,.575),(.058,.036,.04),plum,12)
ball('Nose shine',(.016,-.427,.59),.011,spark,6)
cord('Wide smile',[(-.135,-.315,.625),(-.075,-.385,.7),(.075,-.385,.7),(.135,-.315,.625)],(.007,.013,.013,.007),ink,13,6)
for s in sides:
    line('Polite fang',(s*.062,-.368,.668),(s*.057,-.372,.735),.017,pearl,7,.003)
ball('Juice on the lip',(.03,-.381,.69),(.024,.014,.012),beet,8)
plume('Widow curl',[(0,-.2,.26),(.03,-.29,.2),(-.02,-.31,.15)],[.06,.035,.005],.7,plum,9,8)

# A larger face reads from the counter while the ears keep their floor mark.
p=V((0,-.43,.01))
for o in head.children:
    for v in o.data.vertices: v.co*=1.16
    o.location=p+(o.location-p)*1.16
for s in sides: ear(s)

# Two brass tiers hang about his temples. All eight wicks stand upright.
select(root)
arc('Lower tier',(0,-.05,.075),.255,.015,brass,n=28,h=.2)
arc('Upper tier',(0,-.02,.185),.545,.019,brass,n=36,h=.235)
arc('Upper gilt',(0,-.02,.205),.545,.009,gold,n=36,h=.235)
for s in sides:
    cord('Tier chain',[(s*.52,-.02,.19),(s*.42,-.05,.07),(s*.25,-.05,.075)],.009,gold,8,5)
    cord('Shoulder chain',[(s*.545,.0,.2),(s*.6,.06,.5),(s*.42,.08,.84)],.009,gold,9,5)

def candle(x,y,z,h,r,owner=None):
    barrel('Drip dish',(x,y,z+.006),r*1.75,.018,gold,n=10,end=r*2)
    barrel('Candle',(x,y,z+.012+h/2),r,h,wax,n=10)
    ball('Melted rim',(x,y,z+h+.008),(r*1.06,r*1.06,.014),wax,9)
    cord('Drip',[(x-r*.8,y-r*.7,z+h),(x-r*1.05,y-r*.75,z+h*.66),(x-r*.9,y-r*.75,z+h*.5)],(.008,.013,.007),wax,6,5)
    line('Wick',(x,y,z+h+.01),(x,y,z+h+.045),.006,ink,5)
    return V((x,y,z+h+.03))

def flame(p,k=1):
    loft('Flame',[(p.z,p.x,p.y,.008*k,.008*k),(p.z+.03*k,p.x,p.y,.036*k,.034*k),(p.z+.065*k,p.x,p.y,.028*k,.026*k),
         (p.z+.125*k,p.x+.004,p.y,.003,.003)],fire,9)
    ball('Flame heart',p+Z*.04*k-Y*.02*k,(.018*k,.018*k,.03*k),heart,7)

for x,y,z,h,r in [(-.585,-.05,.195,.2,.034),(-.435,.12,.195,.27,.034),(.435,.12,.195,.27,.034),
                  (-.17,-.2,.085,.075,.026),(0,-.255,.085,.055,.026),(.17,-.2,.085,.075,.026),(0,.17,.195,.2,.034)]:
    flame(candle(x,y,z,h,r),1.3 if h>.15 else .95)
wick=candle(.585,-.05,.195,.2,.034)
light=joint('first_light',wick)
action(light,(11,zero),(13,zero,(0,0,-.09)),(19,zero,(0,0,-.115)))
flame(wick,1.0)

select(root)
# A beet basket for the road, looped over the wider claw.
p=V((-.535,-.1,1.13))
cord('Basket string',[(-.44,-.05,1.45),(-.52,-.1,1.42),p+Z*.17],.011,osier,8,6)
arc('Basket handle',p+Z*.055,.105,.012,osier,0,pi,X,Z,13,h=.12)
loft('Beet basket',[(p.z-.085,p.x,p.y,.06,.05),(p.z-.05,p.x,p.y,.095,.08),(p.z+.045,p.x,p.y,.12,.1),
     (p.z+.07,p.x,p.y,.112,.094)],wicker,14)
for h in (-.045,0,.05):
    arc('Woven osier',p+Z*h,.104+.02*(h>-.02),.011,osier,n=16,h=.088+.017*(h>-.02))
for x,y,k in [(-.055,-.03,.052),(.05,-.035,.056),(.0,.03,.058)]:
    q=p+V((x,y,.095))
    ball('Beet',q,(k,k,k*.95),beet,10)
    for j in (-1,1):
        plume('Beet top',[q+Z*k*.8,q+V((j*.02,0,k+.03)),q+V((j*.05,-.01,k+.055))],[.008,.026,.004],.4,leaf,6,6)
    line('Beet stalk',q+Z*k*.7,q+Z*(k+.035),.009,stalk,5)

# The snuffer slides through his claw and settles over the outermost flame.
for j in (0,1):
    arc('Thumb claw',(.585,-.05,.835+j*.055),.034,.014,plum,n=10)
cord('Thumb',[(.5,-.1,.84),(.55,-.13,.87),(.585,-.09,.865)],(.034,.03,.018),claret,7,8)
hand=joint('snuffer',(.585,-.05,.86))
action(hand,(5,(0,0,0),(0,0,.045)),(11,(0,0,0),(0,0,-.2)),(13,(0,0,0),(0,0,-.245)),
       (15,(0,0,0),(0,0,-.232)),(19,(0,0,0),(0,0,-.245)))
line('Snuffer rod',(.585,-.05,.79),(.585,-.05,1.2),.013,iron,8)
ball('Rod ring',(.585,-.05,1.215),(.026,.016,.026),gold,9)
barrel('Snuffer bell',(.585,-.05,.75),.058,.1,iron,n=14,end=.018)
barrel('Bell lip',(.585,-.05,.703),.063,.016,gold,n=14)
ball('Bell crown',(.585,-.05,.803),.022,gold,9)
save()
