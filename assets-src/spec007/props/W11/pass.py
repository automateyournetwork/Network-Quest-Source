# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Twelve mountain tools for Felix, Eddie, Query and the stranded party."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from workshop import *
assert room=='W11'

hide=col('Tanned hide','c0713f')
hide2=col('Smoked hide','8d4631')
fur=col('Fleece trim','f7e6cb')
rope=col('Hemp rope','e8bf7c')
indigo=col('Alpine indigo','27508c')
snow=col('Packed snow','e4f4f7',.08,.16)
ice=col('Old ice','8fd3e6',.18,.14)
frost=col('Clear frost','c9f3fb',.2,.26)
rime=col('Rime blue','4d9fc4',.14,.06)
crag=col('Violet crag','6d5f77')
crag2=col('Silver crag','929aa8')
crag3=col('Rust crag','8a6263')
shale=col('Dark shale','443f55')
pine=col('Mountain pine','2f6b52')
larch=col('Larch wood','a9603a')
cream=col('Bleached wood','efc995')
resin=col('Pine resin','ffb735',.12,.55)

shapes={'X':(((-1,-1),(1,1)),((-1,1),(1,-1))),
        'Y':(((-1,1),(0,0)),((1,1),(0,0)),((0,0),(0,-1))),
        'Z':(((-1,1),(1,1)),((1,1),(-1,-1)),((-1,-1),(1,-1)))}


def mark(key,x,y,z,k,m,t=.017):
    for (a,b),(c,d) in shapes[key]:
        line('Cut letter '+key,(x+a*k*.7,y,z+b*k),(x+c*k*.7,y,z+d*k),t,m,6)


def stone(x,y,z,rx,ry,h,m,n=9,turn=0,end=.88):
    o=barrel('Laid stone',(x,y,z),rx,h,m,n=n,end=rx*end)
    o.scale.y=ry/rx
    o.rotation_euler.z=turn
    return o


prop('pass-shelter','Three hide bays share one snow bench. A cord runs from every peak to its own stake, marked X, Y or Z.')
block('Snow bench',(0,0,.06),(2.76,1.48,.12),crag,.03)
block('Fresh drift',(0,.12,.13),(2.62,1.18,.05),snow,.02)
for i,(key,m) in enumerate(zip('XYZ',(hide,hide2,hide))):
    x=(i-1)*.9
    top=1.92 if i==1 else 1.78
    for y in (.5,-.2):
        board('Hide bay',[(x-.46,.14),(x+.46,.14),(x+.4,.74),(x,top),(x-.4,.74)],y,.05,m,.01)
    for s in sides:
        mesh('Hide side',[(x+s*.46,-.2,.14),(x+s*.46,.5,.14),(x+s*.4,.5,.74),(x+s*.4,-.2,.74),(x,.5,top),(x,-.2,top)],
             [(0,1,2,3),(3,2,4,5)],m)
        line('Tent pole',(x+s*.47,-.26,.14),(x-s*.09,-.24,top+.2),.03,larch,7,.02)
        line('Hide lacing',(x+s*.4,-.24,.74),(x,-.24,top),.018,fur,5)
        board('Rolled flap',[(x+s*.13,.18),(x+s*.36,.18),(x+s*.33,.7),(x+s*.1,1.12)],-.25,.04,fur if s<0 else rope,.006)
        ball('Peeking eye',(x+s*.07,-.27,.62),(.055,.03,.065),ivory,8)
        ball('Peeking pupil',(x+s*.065,-.3,.615),(.028,.016,.036),ink,6)
    board('Dark doorway',[(x-.28,.15),(x+.28,.15),(x+.25,.68),(x,1.2),(x-.25,.68)],-.235,.03,ink)
    ball('Party hood',(x,-.25,.75),(.18,.05,.09),(teal,ruby,indigo)[i],10)
    # Each cord has the same finish and anchor. No route is favoured.
    line('Supply cord',(x,-.29,top-.02),(x+.36,-.6,.56),.024,red,6)
    line('Supply stake',(x+.36,-.62,.1),(x+.36,-.6,.64),.035,larch,7)
    disk('Stake badge',(x+.2,-.655,.47),.135,indigo,.05,16)
    ring('Stake rim',(x+.2,-.685,.47),.13,.018,gold,16)
    mark(key,x+.2,-.7,.47,.065,paper)
barrel('Smoke cap',(0,.15,2.13),.09,.12,iron,n=8,end=.04)

prop('memory-cairn','Five stones carry their order from the ground up. A brass notch and blue line stay beside the low stone.')
stone(0,0,.05,.54,.4,.1,shale,11)
sizes=((.47,.34,.29,crag2),(.4,.31,.27,crag3),(.35,.28,.26,crag),(.28,.24,.24,crag2),(.2,.18,.2,crag3))
z=.1
for i,(rx,ry,h,m) in enumerate(sizes):
    x=.035*(-1)**i-.04
    stone(x,.02,z+h/2,rx,ry,h-.012,m,9,.2*i)
    q=-ry*.98+.02
    disk('Stone medallion',(x-.04,q,z+h*.5),h*.38,ink,.05,14)
    digit(str(i+1),x-.04,q-.032,z+h*.5,h*.46,glint)
    z+=h
barrel('Snow crown',(0,.02,z+.015),.15,.05,snow,n=9,end=.07)
line('Water staff',(.5,-.12,.05),(.5,-.12,1.3),.032,larch,8)
for i in range(9): line('Staff mark',(.47,-.155,.2+i*.12),(.53,-.155,.2+i*.12),.011,fur,4)
line('Low-water line',(.02,-.37,.41),(.53,-.2,.41),.022,water,6)
for q in ((.34,.33),(.34,.49)): beam('Low notch',(.56,-.17,q[1]),(q[0],-.29,q[1]),.045,.045,gold,.006)
beam('Low notch back',(.55,-.17,.31),(.55,-.17,.51),.05,.05,gold,.006)
ball('Staff cap',(.5,-.12,1.32),.05,red,8)

prop('foxs-altitude-cord','One taut cord closes the top of a lower opening. A gauge stands beside it. The twin compass needles keep their own dial above.')
block('Gauge foot',(0,0,.05),(1.8,.78,.1),shale,.022)
for s in sides:
    line('Cord post',(s*.8,0,.1),(s*.8,0,1.2),.065,larch,9)
    barrel('Post collar',(s*.8,0,.18),.1,.12,crag2,n=9)
    disk('Cord pulley',(s*.8,-.1,.94),.1,brass,.07,14)
    line('Hanging cord',(s*.88,-.12,.92),(s*.88,-.12,.5),.018,rope,5)
    barrel('Cord weight',(s*.88,-.12,.42),.07,.18,iron,n=8,end=.045)
line('Taut altitude cord',(-.8,-.15,1.03),(.8,-.15,1.03),.03,red,8)
block('Lower opening',(-.2,.04,.56),(.72,.05,.88),ink)
for s in sides: block('Opening jamb',(-.2+s*.4,-.02,.56),(.09,.16,.9),crag2,.014)
block('Opening sill',(-.2,-.04,.15),(.9,.24,.1),crag3,.014)
for i in range(3): line('Lower step',(-.45,-.0,.32+i*.2),(.05,-.0,.32+i*.2),.012,rime,5)
block('Altitude gauge',(.46,0,.62),(.2,.06,1.02),cream,.01)
for i in range(11): block('Altitude cut',(.43 if i%5==0 else .41,-.04,.16+i*.092),(.13 if i%5==0 else .08,.02,.016),ink)
beam('Compass stem',(0,.1,1.0),(0,.1,1.4),.1,.08,larch)
c=V((0,-.0,1.42))
disk('Compass case',c,.37,brass,.1,26)
disk('Compass field',c-Y*.05,.32,indigo,.03,26)
for i in range(12):
    a=i*tau/12
    line('Compass cut',c+V((.25*sin(a),-.075,.25*cos(a))),c+V((.3*sin(a),-.075,.3*cos(a))),.012,glint,4)
for a,m,r in ((.62,red,.25),(-.95,frost,.2)):
    v=V((sin(a),0,cos(a)))
    line('Twin needle',c-v*.09-Y*.1,c+v*r-Y*.1,.022,m,6,.006)
disk('Needle pin',c-Y*.11,.04,gold,.05,10)

prop('link-burden-backpack','The pack stands open and empty. Three metal weights hang from separate clips beside it.')
stone(0,.02,.03,.52,.37,.06,shale,10)
block('Pack front',(-.12,-.18,.42),(.6,.1,.66),hide,.04)
block('Pack back',(-.12,.2,.5),(.6,.1,.84),hide2,.04)
for s in sides: block('Pack side',(-.12+s*.28,.0,.44),(.1,.4,.7),hide2,.03)
block('Empty inside',(-.12,.01,.66),(.5,.32,.06),ink)
block('Pack bottom',(-.12,0,.12),(.64,.46,.1),hide2,.03)
sweep('Pack collar',[(-.41,-.22,.76),(.17,-.22,.76),(.19,.2,.84),(-.43,.2,.84)],.038,fur,7,True)
block('Open lid',(-.12,.28,.93),(.56,.08,.22),hide,.03,(-.2,0,0))
block('Front pocket',(-.12,-.255,.34),(.36,.08,.28),hide2,.02)
line('Pocket flap',(-.29,-.3,.47),(.05,-.3,.47),.026,rope,6)
disk('Pocket button',(-.12,-.3,.36),.045,gold,.03,10)
for s in sides: line('Shoulder strap',(-.12+s*.2,-.245,.72),(-.12+s*.2,-.245,.52),.028,rope,6)
line('Approach rail',(.12,-.12,.93),(.52,-.12,.93),.025,steel,8)
line('Rail mast',(.5,-.04,.06),(.5,-.1,.94),.03,larch,7)
for i,(x,w,z,m) in enumerate(((.24,.05,.7,copper),(.35,.07,.5,crag2),(.44,.085,.24,iron))):
    arc('Weight clip',(x,-.16,.9),.035,.013,gold,n=10,u=X,v=Z,h=.06)
    line('Weight cord',(x,-.18,.85),(x,-.18,z+w),.011,rope,5)
    barrel('Approach weight',(x,-.18,z),w*.75,w*2.1,m,n=8,end=w)
    ring('Weight eye',(x,-.18,z+w*1.1),.025,.01,gold,8)

prop('avalanche-wedge','A slate block waits above a pinned trail. When the pass falls, the block fills the gap and both trail ends come free.')
block('Slide foot',(0,.0,.05),(1.7,1.02,.1),shale,.022)
board('Slide bed',[(-.8,.1),(.62,.1),(.5,.16),(-.55,.72),(-.8,.72)],.22,.5,crag,.02)
for i in range(4):
    x=-.44+i*.24
    line('Scree groove',(x,-.04,.68-.128*(i)),(x,.46,.68-.128*(i)),.022,crag2,5)
for x,y,r in ((-.74,-.2,.08),(.72,.2,.1),(.62,.36,.07)): ball('Loose stone',(x,y,.14),(r,r,r*.7),crag3,6)
line('Slide stop',(-.72,.46,.7),(-.72,.46,.98),.035,larch,7)
with joint('poised_slate',cue='slide',effect='retire'):
    block('Slate wedge',(-.4,.2,.79),(.44,.46,.24),slate,.03,(0,.48,0))
    block('Snow on slate',(-.35,.2,.91),(.36,.4,.05),snow,.016,(0,.48,0))
    beam('Holding pin',(-.2,-.09,.5),(-.2,-.09,.8),.05,.05,gold,.006)
    for i in range(7): block('Joined trail',(-.66+i*.22,-.32,.17),(.2,.3,.06),cream if i%2 else larch,.01)
    line('Joined trail rope',(-.76,-.46,.3),(.76,-.46,.3),.02,rope,6)
with joint('fallen_slate',cue='slide',effect='reveal'):
    block('Fallen slate',(.03,-.28,.26),(.44,.34,.24),slate,.03,(0,.22,.12))
    block('Fallen snow',(.05,-.26,.385),(.34,.28,.04),snow,.012,(0,.22,.12))
    for s in sides:
        for i in range(2): block('Free trail',(s*(.7-i*.21),-.32,.16),(.19,.3,.06),cream if i else larch,.01,(0,s*.12*i,s*.1))
        line('Loose trail rope',(s*.76,-.46,.3),(s*.42,-.46,.14),.02,rope,6)
for s in sides:
    line('Trail post',(s*.77,-.46,.08),(s*.77,-.46,.42),.035,larch,7)
    ball('Trail pin',(s*.77,-.46,.43),.045,gold,8)

prop('variance-dividers','Two brass legs open across a curved scale. The dark eligibility hook has its own fixed post and does not touch them.')
block('Divider foot',(0,0,.04),(1.28,.56,.08),shale,.016)
hinge=V((.17,-.02,.82))
arc('Variance scale',(.17,.06,.8),.52,.035,cream,pi*1.21,pi*1.79,X,Z,16)
for i in range(9):
    a=pi*(1.23+.0675*i)
    line('Scale cut',(.17+.47*cos(a),.0,.8+.47*sin(a)),(.17+.56*cos(a),.0,.8+.56*sin(a)),.012,ink,4)
for x in (-.2,.1,.4): stone(.13+x,.12,.12,.09,.09,.1,crag2,7)
for s,q in ((-1,V((-.13,-.12,.09))),(1,V((.55,-.12,.09)))):
    beam('Divider leg',hinge,hinge.lerp(q,.72),.095,.07,gold if s<0 else brass,.012)
    line('Divider point',hinge.lerp(q,.7),q,.036,steel,8,.008)
    disk('Leg screw',hinge.lerp(q,.42)-Y*.05,.036,red,.03,8)
disk('Divider hinge',hinge-Y*.03,.115,brass,.12,18)
star('Hinge star',hinge.x,-.125,hinge.z,.075,ink)
line('Divider grip',hinge+Z*.08,hinge+Z*.14,.035,steel,8)
block('Fixed hook post',(-.5,.02,.43),(.13,.16,.72),crag3,.02)
sweep('Eligibility hook',[(-.5,-.08,.7),(-.5,-.2,.68),(-.43,-.22,.58),(-.4,-.22,.46),(-.47,-.22,.38),(-.55,-.22,.43)],[.045,.045,.042,.038,.03,.012],iron,8)
block('Hook collar',(-.5,.02,.82),(.2,.22,.07),gold,.01)

prop('shelter-status-flag','The upper cloth is one plain triangle. Its folded lower branches stay tied beside the staff.')
stone(-.6,0,.06,.2,.25,.12,crag2,8)
stone(-.58,0,.16,.14,.18,.1,crag3,8)
line('Status staff',(-.62,0,.1),(-.62,0,1.75),.045,larch,9)
ball('Staff finial',(-.62,0,1.78),.055,gold,8)
def cloth(x,z): return (x,.05*sin(x*7),z)
for i in range(6):
    a,b=-.6+i*.225,-.6+(i+1)*.225
    ta,tb=1.68-.04*i,1.68-.04*(i+1)
    ba,bb=1.02+.077*i,1.02+.077*(i+1)
    mesh('Triangular signal',[cloth(a,ba),cloth(b,bb),cloth(b,max(tb,bb+.004)),cloth(a,ta)],[(0,1,2,3)],resin if i%2 else gold)
sweep('Signal hem',[V(cloth(-.6+i*.27,1.68-.048*i))-Y*.02 for i in range(6)],.02,ruby,6)
sweep('Signal hem',[V(cloth(-.6+i*.27,1.02+.0925*i))-Y*.02 for i in range(6)],.02,ruby,6)
disk('Signal badge',(-.33,-.09,1.38),.16,indigo,.04,18)
ring('Signal badge rim',(-.33,-.115,1.38),.155,.02,paper,16)
line('Quiet bar',(-.41,-.13,1.38),(-.25,-.13,1.38),.022,paper,6)
# The branching streamer is a real folded part under its tie.
for i,m in enumerate((rime,pine,ruby)):
    x=-.52+i*.13
    for k in range(5):
        block('Folded streamer',(x+.02*(k%2),-.03-.03*i,.96-k*.105),(.115,.05,.12),m if k%2 else (ice,leaf,red)[i],.006,(.35*(-1)**k,0,.0))
    line('Streamer tail',(x+.02,-.04-.03*i,.52),(x+.07+.05*i,-.05-.03*i,.34-.04*i),.03,m,6,.008)
line('Streamer tie',(-.63,-.11,.76),(-.16,-.13,.76),.026,rope,7)
ball('Streamer knot',(-.4,-.14,.76),.045,rope,8)

prop('quokkas-reply-tree','Six query branches each end in one open brass loop. A paper tag waits on every tip, and no loop has a partner.')
stone(0,.1,.05,.62,.42,.1,shale,11)
sweep('Reply trunk',[(0,.16,.08),(.03,.16,.5),(-.02,.16,.95),(.0,.16,1.2)],[.17,.13,.11,.07],larch,9)
tips=((-.93,.72),(-.86,1.22),(-.42,1.68),(.36,1.62),(.84,1.18),(.92,.7))
for i,(x,z) in enumerate(tips):
    start=V((0,.14,.45+.11*min(i,5-i)+.12))
    sweep('Query branch',[start,V((x*.5,.1,(start.z+z)/2-.04)),V((x*.86,.0,z-.12))],[.07,.05,.034],larch if i%2 else hide2,7)
    c=V((x,-.02,z))
    arc('Unmatched loop',c,.13,.034,gold,.55,tau-.55,X if x<0 else -X,Z,14)
    ball('Loop shoulder',c+V((-.13 if x>0 else .13,0,0))*-1,.045,brass,7)
    line('Query tag cord',c-Z*.13,c-Z*.2-Y*.04,.012,rope,4)
    block('Query tag',c-Z*.27-Y*.05,(.13,.025,.12),paper,.006)
    line('Query tag cut',c+V((-.035,-.07,-.27)),c+V((.035,-.07,-.27)),.012,ruby,4)
for x,z in ((-.4,1.28),(.42,1.24),(-.55,.72),(.56,.76),(.02,1.36)):
    for s in sides: ball('Pine tuft',(x+s*.07,.1,z+.03*s),(.12,.07,.06),pine if s<0 else leaf,7)

prop('frozen-bough','An iced branch bends over a sealed message. A small dial holds three marks and a still hand.')
stone(0,.05,.05,1.16,.48,.1,shale,13)
stone(.0,.08,.13,1.02,.4,.08,rime,13)
arch=[(-1.08,.16,.1),(-1.05,.16,.7),(-.78,.16,1.24),(-.28,.14,1.5),(.35,.14,1.54),(.84,.16,1.2),(1.06,.16,.66),(1.08,.16,.1)]
sweep('Frozen bough',arch,[.13,.11,.1,.09,.09,.09,.1,.12],shale,8)
sweep('Bough ice',[V(p)+V((0,-.05,.07)) for p in arch[1:-1]],[.07,.08,.085,.085,.08,.07],snow,8)
for i,(x,z,h) in enumerate(((-.86,1.08,.32),(-.62,1.3,.42),(-.36,1.4,.28),(-.08,1.45,.36),(.2,1.46,.24),(.48,1.4,.4),(.72,1.24,.3),(.92,1.0,.36))):
    line('Icicle',(x,.06,z),(x,.04,z-h),.06,frost if i%2 else ice,7,.006)
for x,s in ((-.92,-1),(.9,1)): line('Dead twig',(x,.16,1.02),(x+s*.2,.12,1.24),.035,shale,6,.01)
block('Ice block',(.36,-.02,.5),(.92,.4,.68),rime,.06)
block('Clear ice face',(.36,-.23,.5),(.8,.03,.56),frost,.02)
block('Held message',(.36,-.255,.5),(.6,.03,.36),paper,.01)
for s in sides: line('Message fold',(.36+s*.29,-.28,.66),(.36,-.28,.48),.014,copper,5)
disk('Message seal',(.36,-.285,.47),.065,red,.03,12)
for a,b in (((.0,.76),(.14,.7)),((.66,.3),(.73,.24)),((.02,.27),(.1,.33))): line('Ice crack',(a[0],-.255,a[1]),(b[0],-.255,b[1]),.012,snow,4)
c=V((-.58,-.16,.56))
beam('Clock stand',(-.58,.0,.12),(-.58,-.08,.4),.16,.12,iron)
disk('Virtual clock',c,.38,iron,.1,24)
disk('Clock ice',c-Y*.055,.33,indigo,.03,24)
ring('Clock rim',c-Y*.07,.36,.028,ice,22)
for i in range(12):
    a=i*tau/12
    v=V((sin(a),0,cos(a)))
    line('Clock tick',c+v*.27-Y*.085,c+v*.3-Y*.085,.01,frost,4)
for i in range(3):
    a=(i+1)*tau/3
    v=V((sin(a),0,cos(a)))
    disk('Minute mark',c+v*.24-Y*.09,.042,red if i==2 else resin,.03,10)
line('Still hand',c-Y*.1,c+V((.0,-.1,.17)),.018,snow,6,.006)
disk('Clock pin',c-Y*.105,.036,gold,.03,8)

prop('spoke-drawcord','One rope knot feeds six hide sleeves. Every cuff has a cord and toggle, so each road can close alone.')
stone(0,.02,.05,.72,.46,.1,shale,12)
beam('Knot post',(0,.16,.08),(0,.14,1.2),.17,.14,larch,.02)
c=V((0,-.04,1.17))
for i,a in enumerate((-.42,.08,.62,pi-.62,pi-.08,pi+.42)):
    v=V((cos(a),0,sin(a)))
    p=c+V((v.x*.98,0,v.z*.47))
    d=(p-c).normalized()
    line('Hide sleeve',c+d*.16,p-d*.14,.1,(hide,hide2)[i%2],10,.135)
    line('Sleeve seam',c+d*.2-Y*.11,p-d*.16-Y*.14,.012,fur,4)
    line('Sleeve cuff',p-d*.16,p-d*.02,.155,fur,12,.135)
    line('Cuff opening',p-d*.02,p-d*.012,.095,ink,12)
    q=p-d*.09
    line('Cuff cord',q-Y*.15,q-Y*.17-Z*.15,.014,red,5)
    ball('Cuff toggle',q-Y*.17-Z*.17,(.035,.03,.045),gold,7)
for k in range(3):
    a=k*pi/3
    u=X*cos(a)+Z*sin(a)
    arc('Central knot',c-Y*.1,.2,.05,rope if k%2 else cream,u=u,v=(Z*cos(a)-X*sin(a))*.62-Y*.3,n=18)
ball('Knot heart',c-Y*.12,(.13,.1,.13),rope,10)
disk('Knot token',c-Y*.23,.075,indigo,.04,14)
star('Knot star',c.x,c.y-.26,c.z,.055,glint)

prop('bandwidth-bottleneck','Three marked cups share one stream. The bright middle neck is much narrower than the cups above and below it.')
stone(0,.0,.04,.48,.36,.08,shale,10)
for s in sides:
    line('Cup rod',(s*.42,.12,.06),(s*.42,.12,1.22),.028,iron,8)
for z,r,e,h,m in ((.25,.27,.36,.28,crag2),(.63,.12,.19,.2,crag3),(1.04,.23,.35,.3,crag2)):
    barrel('Measuring cup',(0,-.02,z),r,h,m,n=18,end=e)
    barrel('Cup lip',(0,-.02,z+h/2),e+.012,.035,gold,n=18)
    barrel('Cup level',(0,-.02,z+h/2+.02),e*.86,.012,resin,n=18)
    beam('Cup bracket',(-.42,.12,z),(.42,.12,z),.05,.05,iron)
    for i in range(3): line('Cup cut',(-.07,-r-.02-(e-r)*(.3+.2*i)-.02,z-.2*h+.2*h*i),(.07 if i!=1 else .02,-r-.02-(e-r)*(.3+.2*i)-.02,z-.2*h+.2*h*i),.012,ink,5)
barrel('Resin neck',(0,-.02,.815),.05,.2,resin,n=12,end=.075)
barrel('Resin neck',(0,-.02,.46),.045,.18,resin,n=12,end=.05)
for s in sides:
    board('Neck pinch',[(s*.2,.76),(s*.08,.82),(s*.2,.88)],-.05,.12,red,.008)
ball('Resin drop',(0,-.02,.42),(.05,.05,.07),resin,8)

prop('classic-metric-mill','Two marked hoppers feed one stone gear. The hand crank turns it through a small reduction ring above the old bead counter.')
block('Mill foot',(0,0,.05),(1.44,1.0,.1),shale,.022)
block('Mill frame',(0,.26,.38),(1.2,.3,.56),larch,.024)
c=V((-.1,-.04,.68))
disk('Stone gear',c,.37,crag2,.2,24)
for i in range(14):
    a=i*tau/14
    v=X*cos(a)+Z*sin(a)
    block('Stone tooth',c+v*.4,(.11,.2,.095),crag if i%2 else crag2,.01,(0,-a,0))
for i in range(5):
    a=i*tau/5+pi/2
    line('Milling groove',c+V((.13*cos(a),-.105,.13*sin(a))),c+V((.32*cos(a+.3),-.105,.32*sin(a+.3))),.018,shale,5)
ring('Reduction ring',c-Y*.13,.19,.04,brass,20)
for i in range(10):
    a=i*tau/10
    disk('Reduction tooth',c+V((.135*cos(a),-.14,.135*sin(a))),.02,gold,.05,6)
disk('Mill axle',c-Y*.13,.065,iron,.12,12)
for s,m in ((-1,rime),(1,resin)):
    x=c.x+s*.27
    barrel('Input hopper',(x,.1,1.17),.07,.24,larch,n=4,end=.21).rotation_euler.z=pi/4
    barrel('Hopper grain',(x,.1,1.292),.18,.015,m,n=4).rotation_euler.z=pi/4
    line('Hopper spout',(x,.1,1.08),(c.x+s*.13,.04,.98),.055,iron,8)
    disk('Hopper badge',(x,-.075,1.19),.055,ink,.03,12)
    if s<0: line('Bandwidth cut',(x-.03,-.1,1.19),(x+.03,-.1,1.19),.012,glint,5)
    else:
        for t in sides: line('Delay cut',(x+t*.018,-.1,1.16),(x+t*.018,-.1,1.22),.01,glint,5)
line('Crank shaft',(.2,.0,.68),(.58,.0,.68),.045,iron,9)
beam('Crank arm',(.57,-.02,.68),(.6,-.16,.94),.06,.06,steel,.008)
line('Crank handle',(.5,-.18,.96),(.7,-.18,.96),.04,red,9)
block('Bead tray',(-.0,-.42,.15),(1.26,.12,.1),larch,.012)
for j in range(2):
    line('Bead wire',(-.6,-.43,.24+j*.09),(.6,-.43,.24+j*.09),.012,steel,5)
    for i in range(7): ball('Counter bead',(-.5+i*.125+(.2 if i>3+j else 0),-.43,.24+j*.09),(.045,.04,.04),(ruby,resin)[j],7)
for s in sides: line('Bead frame',(s*.61,-.43,.12),(s*.61,-.43,.38),.028,gold,7)
save()
