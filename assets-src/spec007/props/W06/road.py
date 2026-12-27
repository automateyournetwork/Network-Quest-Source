# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Twelve road-keeping tools for Sir Static's viaduct."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from workshop import *
assert room=='W06'

granite=col('Royal granite','b9836a')
chalk=col('Chisel light','ffe9c4',0,.16)
cork=col('Harbour cork','c98a4e')
flood=col('Flood ink','1b7f92',.12,.1)
glaze=col('Clear slate','4fb3b4',.1,.12)
hide=col('Saddle hide','8a3a2b')


def ashlar(x,y,z,w,d,h,rows,finish=(granite,stone)):
    """Coursed stone with broken joints, laid from the contact upward."""
    course=h/rows
    for j in range(rows):
        n=max(2,round(w/.42))
        shift=.5 if j%2 else 0
        cuts=[-w/2]+[-w/2+(i+shift)*w/n for i in range(0 if shift else 1,n)]+[w/2]
        for i,(a,b) in enumerate(zip(cuts,cuts[1:])):
            block('Ashlar',(x+(a+b)/2,y,z+(j+.5)*course),(b-a-.012,d,course-.012),finish[(i+j)%2],.014)


def cog(p,r,teeth,m,rim,d=.13):
    p=V(p)
    disk('Cog web',p,r*.8,m,d*.7,20)
    ring('Cog rim',p-Y*d*.3,r*.8,r*.07,rim,20)
    for i in range(teeth):
        a=i*tau/teeth
        v=X*cos(a)+Z*sin(a)
        block('Cog tooth',p+v*r*.89,(r*.24,d,tau*r/teeth*.46),rim,.006,(0,-a,0))
    for i in range(5):
        a=i*tau/5+.3
        disk('Cog window',p+(X*cos(a)+Z*sin(a))*r*.5-Y*d*.37,r*.15,ink,.02,10)


prop('knights-road-plinth','Squared courses under a socketed post. The long blade points on. A spare blade waits in the side cleats, three chisel strokes against one.')
ashlar(0,0,.09,1.68,.86,.42,2)
block('Plinth foot',(0,0,.045),(1.86,1.0,.09),grout,.02)
block('Plinth cap',(0,0,.55),(1.78,.94,.085),chalk,.02)
barrel('Iron socket',(0,.05,.645),.2,.13,iron,n=8)
block('Sign post',(0,.05,.9),(.15,.15,.62),ebony,.02)
for z in (.755,1.14): block('Socket strap',(0,.03,z),(.2,.2,.05),gold,.01)
blade=[(-1.13,-.15),(.63,-.15),(.63,-.3),(1.25,0),(.63,.3),(.63,.15),(-1.13,.15),(-.97,0)]
board('Granite blade',[(x,z+.945) for x,z in blade],-.1,.12,slate,.018)
board('Chalk face',[(x*.94+.02,z*.8+.945) for x,z in blade],-.17,.035,chalk)
for i in range(3):
    line('Chisel stroke',(-.68+i*.17,-.196,.86),(-.6+i*.17,-.196,1.03),.026,ink,6)
for x in (-.16,.16): rivet((x,-.2,.945),.045,brass)
# The far crossing is cut into the front face.
arc('Bridge glyph',(-.36,-.436,.22),.2,.025,ink,0,pi,X,Z,12,.17)
line('Bridge glyph',(-.7,-.44,.42),(.0,-.44,.42),.022,ink,6)
for x in (-.62,-.1): line('Bridge glyph',(x,-.44,.21),(x,-.44,.42),.022,ink,6)
with joint('spare_blade',(.45,-.468,.3)):
    board('Spare blade',[(-.32,-.075),(.13,-.075),(.13,-.15),(.38,0),(.13,.15),(.13,.075),(-.32,.075)],0,.05,honey,.01)
    line('Spare stroke',(-.16,-.034,-.045),(-.13,-.034,.045),.016,ink,6)
for x in (.24,.62): block('Blade cleat',(x,-.462,.16),(.06,.09,.06),iron,.008)

prop('distant-drawbridge','A crenellated near arch holds. A map strip rides the hinged far leaf. The far tower keeps its roller and an empty cradle.')
# Near gate, always standing.
for y in sides:
    ashlar(-1.52,y*.5,0,.8,.3,1.0,4)
block('Near lintel',(-1.48,0,1.045),(.96,1.3,.13),chalk,.025)
for i in range(7):
    a=pi*(i+.5)/7
    block('Near voussoir',(-1.5+.3*cos(a),-.63,.53+.36*sin(a)),(.17,.1,.13),ivory if i%2 else rust,.012,(0,-a,0))
block('Gate shadow',(-1.5,-.63,.32),(.4,.06,.5),ink,.03)
for y in sides:
    block('Gallows post',(-1.42,y*.52,1.62),(.13,.13,1.02),ebony,.014)
    block('Gallows foot',(-1.42,y*.52,1.16),(.22,.22,.12),brass,.014)
    beam('Gallows brace',(-1.42,y*.52,1.7),(-1.02,y*.52,2.07),.08,.08,oak)
    disk('Sheave',(-.98,y*.52-.05,2.06),.11,gold,.07,12)
beam('Gallows beam',(-1.42,-.62,2.13),(-1.42,.62,2.13),.15,.15,oak,.015)
for x in (-1.84,-1.62): block('Merlon',(x,-.52,1.2),(.15,.24,.18),stone,.014)
star('Near seal',-1.42,-.63,2.13,.1,glint)
# Far tower with an open receiving cradle.
block('Far footing',(1.66,0,.03),(.6,1.3,.06),grout,.012)
ashlar(1.68,0,0,.52,1.24,.96,4,(slate,granite))
block('Far sill',(1.66,0,1.0),(.58,1.34,.09),chalk,.02)
for y in sides:
    barrel('Far spire',(1.7,y*.42,1.44),.15,.8,teal,n=8)
    barrel('Far roof',(1.7,y*.42,2.0),.22,.38,ruby,n=8,end=.02)
    ball('Far finial',(1.7,y*.42,2.22),.05,gold,8)
    block('Far light',(1.7,y*.42-.14,1.5),(.1,.05,.24),fire,.01)
block('Fixed far landing',(1.14,0,1.09),(.64,1.16,.12),stone,.016)
block('Landing map',(1.12,0,1.16),(.6,.82,.03),paper,.006)
for y in sides: beam('Landing corbel',(1.42,y*.4,.55),(.95,y*.4,1.02),.14,.13,granite,.014)
barrel('Map roller',(1.36,0,1.24),.1,.62,paper,Y,12)
for y in sides: barrel('Roller knob',(1.36,y*.34,1.24),.065,.1,gold,Y,10)
# Independent leaf, matching the room's original hinge and swing.
with joint('far_leaf',(-.755,0,1.103),'cut','turn',-.739):
    for i in range(6):
        block('Leaf sleeper',(.13+i*.245,0,-.02),(.225,1.12,.12),oak if i%2 else honey,.014)
    block('Map strip',(.745,0,.055),(1.44,.82,.035),paper,.008)
    for i in range(4):
        block('Far road',(.2+i*.36,-.04+.09*sin(i*1.4),.08),(.24,.12,.022),red,.006,(0,0,.32*cos(i*1.4)))
    for y in sides:
        block('Leaf strap',(.745,y*.5,.05),(1.48,.08,.075),iron,.01)
        line('Leaf rail',(.05,y*.54,.34),(1.45,y*.54,.34),.034,gold,6)
        for i in range(4):
            line('Leaf baluster',(.06+i*.455,y*.54,.03),(.06+i*.455,y*.54,.34),.026,ivory,6)
    for i in range(3):
        line('Leaf lattice',(.06+i*.455,-.56,.3),(.515+i*.455,-.56,.07),.021,rust,5)
    barrel('Hinge pin',(0,0,0),.11,1.3,steel,Y,12)
    barrel('Hinge jewel',(0,-.68,0),.075,.07,red,Y,10)
with joint('taut_chains',cue='cut',effect='retire'):
    for y in sides:
        a,b=V((-.98,y*.52,2.06)),V((.66,y*.54,1.44))
        line('Hoist cable',a,b,.022,iron,6)
        for k in range(1,9): ball('Hoist link',a.lerp(b,k/9),.044,gold,6)
with joint('parted_chains',cue='cut',effect='reveal'):
    for y in sides:
        for k in range(5): ring('Loose link',(-.95+.02*k,y*.52-.02,1.93-.1*k),.047,.016,gold,8)

prop('probe-tether-reel','A crank drum pays one taut wire to a living branch. The single dot marks the pinned test path.')
for s in sides:
    for y in sides:
        beam('Reel trestle',(s*.35-.1,y*.36,.05),(s*.35-.1,0,.6),.08,.08,oak,.01)
    block('Trestle foot',(s*.35-.1,0,.04),(.13,.84,.08),iron,.014)
    barrel('Drum flange',(s*.27-.1,0,.6),.4,.07,brass,X,18)
    barrel('Flange rim',(s*.31-.1,0,.6),.41,.028,gold,X,18)
barrel('Wire bed',(-.1,0,.6),.26,.5,copper,X,16)
for i in range(6): barrel('Wound wire',(-.29+i*.075,0,.6),.31,.055,aqua if i%2 else water,X,16)
line('Drum axle',(-.5,0,.6),(.36,0,.6),.05,iron,8)
beam('Drum crank',(-.485,0,.6),(-.485,-.2,.8),.045,.06,steel)
line('Crank grip',(-.53,-.2,.8),(-.41,-.2,.8),.045,red,8)
sweep('Primary branch',[(.36,.2,.012),(.39,.2,.42),(.34,.16,.78),(.42,.1,1.1),(.36,.08,1.24)],[.08,.065,.055,.045,.02],ebony,8)
sweep('Branch twig',[(.35,.16,.76),(.22,.1,.95),(.16,.06,1.12)],[.045,.034,.012],ebony,7)
for x,z in ((.17,1.1),(.27,.98),(.47,1.17),(.34,1.23)): ball('Branch leaf',(x,.05,z),(.07,.035,.045),leaf,8)
line('Taut tether',(-.02,-.3,.62),(.37,.09,.86),.02,aqua,6)
for z in (.82,.87,.92): arc('Tether knot',(.37,.13,z),.075,.02,aqua,n=10)
disk('Probe tag',(.4,-.03,.66),.12,ivory,.04,14)
ring('Probe tag rim',(.4,-.055,.66),.115,.018,gold,14)
disk('Probe dot',(.4,-.06,.66),.045,red,.02,10)

prop('floating-causeway','A flooded chart opens in a long slit. The cork road rides above it on lashed floats, with two spare strokes on the near pier.')
block('Chart tray',(0,0,.05),(3.08,1.08,.1),ebony,.02)
for y in sides:
    block('Flooded chart',(0,y*.34,.12),(2.98,.36,.05),flood,.01)
    for i in range(6):
        arc('Tide line',(-1.2+i*.48,y*.34,.155),.13,.014,aqua,.2,2.9,n=8,h=.07)
block('Chart slit',(0,0,.115),(2.86,.27,.03),ink)
crown=lambda x:.55+.2*cos(x*1.12)
for i in range(11):
    x=(i-5)*.262
    z=crown(x)
    barrel('Cork float',(x,0,z),.125,.94,cork if i%2 else honey,Y,10)
    block('Cork roadbed',(x,0,z+.14),(.25,.86,.07),paper if i%2 else ivory,.012,(0,.2*sin(x*1.12),0))
    line('Lashing',(x-.13,-.4,z+.2),(x+.13,-.4,z+.2),.024,red,6)
for y in sides:
    rail=[((i-5)*.262,y*.42,crown((i-5)*.262)+.36) for i in range(11)]
    sweep('Causeway rope',rail,.022,gold,6)
    for p in rail[::2]: line('Rope stanchion',V(p)-Z*.22,p,.026,oak,6)
for s in sides:
    beam('Rising strut',(s*.62,0,.12),(s*.62,0,.56),.08,.12,iron)
    block('Landing pier',(s*1.42,0,.32),(.22,.98,.44),stone,.02)
for i in (0,1): line('Spare stroke',(-1.46+i*.08,-.5,.18),(-1.46+i*.08,-.5,.36),.018,ink,6)

prop('heartbeat-escapement','Two unequal wheels share a frame. Hummingbird wings rock as pallets between a close single beat and a long distant one.')
block('Clock bed',(0,0,.05),(1.9,1.0,.1),iron,.024)
block('Bed felt',(0,0,.11),(1.74,.84,.03),ruby,.012)
for s in sides:
    beam('Clock frame',(s*.82,.25,.1),(s*.12,.25,1.5),.1,.1,brass,.014)
beam('Clock tie',(-.62,.25,.56),(.62,.25,.56),.07,.07,brass)
cog((-.44,.02,.6),.47,15,teal,gold)
cog((.52,.02,.43),.3,8,ruby,gold)
disk('Local hub',(-.44,-.1,.6),.13,ivory,.08,12)
disk('Local mark',(-.44,-.15,.6),.05,ink,.03,10)
disk('Remote hub',(.52,-.1,.43),.13,ivory,.08,12)
for x in sides: disk('Remote mark',(.52+x*.05,-.15,.43),.032,ink,.03,10)
disk('Verge bearing',(0,.0,1.42),.13,gold,.5,14)
for s in sides:
    root=V((0,-.2,1.42))
    for k in range(5):
        a=.32+k*.27
        q=root+V((s*(.88-.09*k)*cos(a),0,.23-.93*sin(a)*.62))
        line('Wing pallet',root+V((s*.06,0,-.02*k)),q,.03,(aqua,water,jade,teal,ink)[k],6,.06)
        ball('Wing tip',q,(.06,.04,.05),(aqua,water,jade,teal,ink)[k],8)
ball('Verge breast',(0,-.24,1.37),(.11,.09,.17),red,10)
ball('Verge head',(0,-.27,1.56),(.1,.09,.1),jade,10)
line('Verge beak',(.05,-.32,1.57),(.27,-.36,1.6),.028,ink,6,.006)
line('Pendulum',(0,-.18,1.3),(.06,-.2,.42),.022,steel,6)
disk('Pendulum bob',(.06,-.22,.33),.13,gold,.07,16)
star('Beat star',.06,-.27,.33,.08,ink)

prop('discard-funnel','A wide dark gullet under a dressed rim. Two narrow roads keep their own troughs around it, each marked with its own small arch.')
stretch=.53
def bowl(name,z,r,h,m,end=None,n=26):
    barrel(name,(0,0,z),r,h,m,n=n,end=end).scale.y=stretch
bowl('Funnel foot',.05,.62,.1,grout)
bowl('Funnel stem',.24,.36,.3,slate,.42)
bowl('Funnel throat',.56,.42,.36,granite,.9)
bowl('Funnel lip',.8,.93,.14,stone,1.0)
bowl('Funnel dark',.875,.86,.02,ink)
bowl('Funnel deep',.89,.5,.014,ebony)
for i in range(18):
    a=i*tau/18
    block('Rim stone',(.93*cos(a),.93*stretch*sin(a),.93),(.27,.17,.13),chalk if i%2 else stone,.018,(0,0,atan2(stretch*cos(a),-sin(a))))
for k in range(3):
    arc('Swallow line',(0,0,.905),.74-.2*k,.016,slate,n=24,h=(.74-.2*k)*stretch)
for s in sides:
    path=[V((s*.98,.5,1.12)),V((s*1.1,.2,1.0)),V((s*1.12,-.16,.76)),V((s*1.06,-.46,.42))]
    sweep('Bypass trough',path,.085,brass,8)
    sweep('Bypass road',[p+V((0,-.045,.05)) for p in path],.045,aqua if s>0 else jade,8)
    block('Bypass pier',(s*1.07,-.42,.17),(.2,.24,.34),stone,.018)
    arc('Bypass arch',(s*1.07,-.55,.1),.06,.02,ink,0,pi,X,Z,8,.12)
    block('Bypass post',(s*.98,.52,.54),(.12,.12,1.08),oak,.012)
    board('Bypass blade',[(s*1.22,1.12),(s*1.04,1.02),(s*.76,1.02),(s*.76,1.2),(s*1.04,1.2)],.44,.05,aqua if s>0 else jade,.006)

prop('host-milestone','A tapered slate needle with one complete four-cell address. Its low neighbour leaves the last cell open.')
block('Milestone foot',(0,.02,.06),(.86,.78,.12),grout,.022)
block('Milestone step',(-.06,.08,.17),(.62,.56,.11),stone,.02)
barrel('Slate needle',(-.08,.08,1.08),.33,1.74,slate,n=4,end=.22)
barrel('Needle point',(-.08,.08,2.05),.22,.2,steel,n=4,end=.012)
for z in (.36,1.86): barrel('Needle band',(-.08,.08,z),.33-.11*(z-.21)/1.74+.02,.06,gold,n=4)
block('Host plate',(-.08,-.18,1.4),(.3,.05,.62),ink,.014)
for i in range(4): block('Host cell',(-.08,-.214,1.62-.146*i),(.18,.03,.095),glint,.008)
ring('Host target',(-.08,-.18,.82),.11,.022,gold,14)
disk('Host dot',(-.08,-.19,.82),.045,red,.03,10)
block('Network stone',(.29,-.2,.36),(.24,.24,.5),granite,.03)
for i in range(4): block('Network cell',(.29,-.33,.52-.1*i),(.14,.025,.062),ivory if i<3 else ink,.006)

prop('surveyors-spur-clamp','Two jaws on one screw. The left holds a named trail, the right a single gate.')
block('Clamp bed',(0,.02,.045),(1.22,.8,.09),iron,.02)
block('Trail bed',(-.3,-.02,.12),(.56,.6,.06),oak,.01)
for i in range(3): block('Trail dash',(-.3,-.2+.18*i,.16),(.1,.12,.02),paper,.004)
for s in sides:
    block('Gate jamb',(.33+s*.17,.0,.29),(.08,.16,.4),stone,.012)
arc('Gate head',(.33,0,.47),.17,.045,stone,0,pi,X,Z,10,.14)
block('Gate leaf',(.33,.03,.28),(.25,.05,.36),teal,.01)
rivet((.4,-.01,.28),.025)
line('Clamp screw',(-.58,0,.8),(.58,0,.8),.05,steel,10)
for i in range(9): barrel('Screw thread',(-.44+i*.11,0,.8),.066,.024,gold,X,10)
for c,m in ((-.3,copper),(.33,brass)):
    for s in sides:
        sweep('Locking jaw',[(c+s*.05,0,.8),(c+s*.21,-.02,.76),(c+s*.245,-.04,.5),(c+s*.235,-.04,.3),(c+s*.2,-.04,.2)],[.06,.066,.06,.05,.035],m,8)
    disk('Jaw boss',(c,-.03,.8),.12,m,.16,14)
    disk('Jaw seal',(c,-.12,.8),.065,ink,.03,12)
line('Trail mark',(-.34,-.14,.8),(-.26,-.14,.8),.014,glint,6)
ring('Gate mark',(.33,-.14,.8),.032,.011,glint,10)
barrel('Clamp wheel',(-.585,0,.8),.13,.05,red,X,12)
beam('Clamp stay',(.02,.24,.09),(.02,.06,.78),.08,.08,iron)
block('Clamp name plate',(-.3,-.36,.14),(.4,.03,.12),paper,.006,tilt)
for i in range(3): line('Named trail',(-.43+i*.13,-.39,.15),(-.36+i*.13,-.39,.15),.012,ink,5)

prop('recovery-semaphore','A post on a timber ramp. The low arm follows the bridge. The room keeps the separate upper arm for the returned probe.')
board('Repair ramp',[(-.41,0),(.41,0),(.41,.07),(.0,.24),(-.41,.24)],0,.8,oak,.014)
for i in range(4): block('Ramp cleat',(.06+i*.1,-.02,.235-i*.045),(.04,.74,.03),gold,.004,(0,.39,0))
block('Post shoe',(0,.04,.3),(.26,.26,.16),iron,.02)
block('Signal post',(0,.04,1.16),(.13,.13,1.7),teal,.016)
for z in (.46,.9,1.4,1.92): block('Post collar',(0,.04,z),(.18,.18,.05),gold,.01)
barrel('Post cap',(0,.04,2.04),.13,.13,ruby,n=8,end=.02)
for i in range(6): line('Ladder rung',(.07,.0,.5+i*.2),(.24,.0,.5+i*.2),.018,steel,6)
line('Ladder rail',(.24,.0,.38),(.24,.0,1.6),.022,steel,6)
with joint('bridge_arm',(0,-.13,1.16),'cut','turn',.95):
    beam('Bridge arm',(.16,0,0),(-.38,0,0),.09,.07,ivory,.01)
    block('Bridge flag',(-.29,-.02,0),(.17,.07,.25),red,.014)
    arc('Bridge flag arch',(-.29,-.065,-.04),.055,.014,paper,0,pi,X,Z,8,.07)
    ball('Bridge weight',(.2,0,0),.075,iron,10)
    disk('Bridge pivot',(0,-.03,0),.09,gold,.1,12)
line('Counter cord',(.2,-.08,1.1),(.2,-.08,.62),.012,ivory,5)
barrel('Counterweight',(.2,-.08,.54),.075,.16,copper,n=10,end=.055)

prop('serial-prayer-wheel','A latched lower drum bears one stroke. Two small vanes above it wait for the link and carry two.')
block('Wheel foot',(0,0,.07),(2.5,1.4,.14),grout,.03)
block('Wheel deck',(0,0,.17),(2.32,1.26,.07),teal,.02)
line('Index spindle',(0,0,.2),(0,0,2.6),.07,steel,12)
barrel('Link drum',(0,0,.86),.62,1.02,ruby,n=16)
for z in (.35,1.37): barrel('Drum rim',(0,0,z),.67,.09,gold,n=16)
for i in range(16):
    a=(i+.5)*tau/16
    if sin(a)<.25: block('Drum tablet',(.625*cos(a),.625*sin(a),.86),(.03,.16,.72),ivory if i%2 else copper,.01,(0,0,a))
for i in range(12):
    a=i*tau/12
    line('Index peg',(.66*cos(a),.66*sin(a),1.42),(.66*cos(a),.66*sin(a),1.54),.026,glint,6)
disk('Link seal',(0,-.655,.86),.23,ink,.06,20)
ring('Link seal rim',(0,-.69,.86),.22,.028,gold,20)
line('Link stroke',(0,-.7,.73),(0,-.7,.99),.036,paper,7)
# The catch crosses the drum's rim before the upper pair can turn.
block('Catch post',(.86,-.38,.72),(.13,.13,1.1),iron,.014)
beam('Link catch',(.88,-.42,1.24),(.4,-.6,1.24),.08,.1,steel,.01)
sweep('Catch hook',[(.44,-.6,1.25),(.34,-.64,1.27),(.3,-.64,1.37),(.36,-.63,1.44)],.034,steel,7)
ball('Catch grip',(.93,-.4,1.3),.075,red,10)
barrel('Upper table',(0,0,1.66),.44,.07,brass,n=16)
for s in sides:
    c=V((s*.62,0,2.02))
    beam('Vane arm',(0,0,2.02),c,.07,.08,iron)
    for k in range(4):
        a=k*pi/2+.5
        block('Negotiation vane',c+X*.17*cos(a)+Y*.17*sin(a),(.29,.03,.42),(jade,aqua,jade,aqua)[k] if s<0 else (honey,gold,honey,gold)[k],.008,(0,0,a))
    line('Vane pin',c-Z*.27,c+Z*.27,.032,steel,8)
    disk('Vane badge',c-Y*.33,.14,ink,.05,14)
    for k in sides: line('Vane stroke',c+V((k*.04,-.36,-.07)),c+V((k*.04,-.36,.07)),.018,paper,6)
for i,(r,h) in enumerate(((.68,.18),(.46,.17))): barrel('Wheel canopy',(0,0,2.48+i*.15),r,h,teal if i==0 else ruby,n=8,end=r*.58)
barrel('Canopy lip',(0,0,2.4),.7,.04,gold,n=8)
ball('Canopy jewel',(0,0,2.76),.09,glint,10)
for s in sides:
    line('Canopy post',(s*1.1,.32,.2),(s*1.1,.32,1.2),.055,oak,8)
    ball('Post lamp',(s*1.1,.32,1.28),.1,amber,10)

prop('pppoe-bundle-belt','A packet roll of fixed length. The buckled cinch spends eight punched places before the remaining ruled paper.')
for s in sides:
    block('Roll cradle',(s*.68,.03,.09),(.16,.74,.18),oak,.02)
    for y in sides: block('Cradle horn',(s*.68,.03+y*.32,.22),(.16,.1,.14),oak,.014)
barrel('Packet roll',(0,.03,.52),.35,1.86,paper,X,20)
for s in sides:
    barrel('Roll end',(s*.935,.03,.52),.31,.03,ivory,X,20)
    barrel('Roll core',(s*.955,.03,.52),.08,.06,copper,X,12)
for i in range(9): barrel('Payload rule',(-.1+i*.11,.03,.52),.354,.014,water,X,20)
barrel('Leather cinch',(-.56,.03,.52),.385,.42,hide,X,20)
for x in (-.74,-.38): barrel('Cinch stitch',(x,.03,.52),.392,.022,gold,X,20)
block('Cinch tongue',(.02,-.375,.52),(1.32,.04,.19),hide,.014)
for i in range(8):
    disk('Cinch hole',(-.26+i*.118,-.4,.52),.035,ink,.02,10)
    ring('Cinch eyelet',(-.26+i*.118,-.405,.52),.04,.011,gold,10)
for z in (.38,.66): block('Buckle bar',(-.52,-.415,z),(.3,.05,.05),gold,.01)
for x in (-.65,-.39): block('Buckle side',(x,-.415,.52),(.05,.05,.33),gold,.01)
line('Buckle tongue',(-.63,-.43,.52),(-.34,-.43,.52),.02,steel,7)
sweep('Carry strap',[(-.56,.03,.9),(-.42,.03,1.0),(-.2,.03,1.0),(-.06,.03,.87)],.03,hide,7)

prop('detour-tracing-slate','A clear sheet stands proud of the pinned packet on an offset hinge. The old road breaks at both sides. The traced detour climbs and crosses above it.')
block('Slate sill',(0,-.36,.045),(2.8,.22,.09),oak,.016)
for s in sides:
    block('Slate foot',(s*1.34,-.02,.05),(.16,.9,.1),iron,.016)
    block('Slate stile',(s*1.37,.38,.56),(.1,.12,1.02),oak,.012)
    beam('Slate prop',(s*1.37,-.3,.1),(s*1.37,.32,.62),.05,.05,brass)
block('Paper under-map',(-.02,.45,.6),(2.62,.02,.94),paper,.006)
block('Clear sheet',(.0,.36,.58),(2.58,.03,.88),glaze,.008)
for z in (.13,1.06): block('Sheet edge',(0,.35,z),(2.64,.05,.035),glint,.008)
for z in (.34,.78):
    barrel('Offset hinge',(-1.39,.3,z),.05,.18,gold,Z,10)
    block('Hinge leaf',(-1.3,.31,z),(.12,.03,.1),gold,.006)
# Each side keeps a cut end of the original route. Only the tracing joins them.
for s in sides:
    line('Broken road',(s*1.24,.32,.34),(s*1.04,.32,.34),.035,ink,7)
    line('Road break',(s*1.0,.31,.27),(s*1.06,.31,.41),.022,ink,6)
    disk('Route end',(s*1.18,.31,.34),.085,gold,.05,16)
    disk('Route eye',(s*1.18,.28,.34),.04,red,.03,10)
sweep('Traced detour',[(-1.18,.29,.44),(-1.18,.29,.8),(-1.06,.29,.985),(1.06,.29,.985),(1.18,.29,.8),(1.18,.29,.44)],.042,red,8)
for x in (-.75,-.25,.25,.75): board('Detour chevron',[(x-.06,.92),(x+.07,.985),(x-.06,1.05),(x-.01,.985)],.235,.02,paper)
for s in sides: line('Clear glint',(s*1.1,.33,.5),(s*1.02,.33,.7),.014,glint,5)
line('Chalk stylus',(1.1,-.38,.12),(1.34,-.34,.14),.028,ivory,8,.01)
block('Eraser felt',(-1.12,-.36,.13),(.26,.13,.09),ruby,.014)
save()
