# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Stone Road. A ruined royal viaduct, a stone arrow, and the last paper boat."""
from atelier import *


def high_country():
    sky((255,182,107),(91,98,156),vellum)
    frame('sunset_pass')
    sun((-3.04,17,-1.392),.735)
    far=col('Distant chalk','997287')
    haze=col('Heather','60405e')
    violet=col('Valley shadow','3c3a58')
    for j in range(16):
        x=(j-7)*2.4+rand(-.59,.72)
        ridge((x,16.08,-2.73),rand(2.28,3.9),rand(1.59,3.02),[far,haze,peach],vellum)
    for j in range(17):
        x=(j-8)*2.12+rand(-.53,.67)
        ridge((x,13.18,-3.54),rand(2.28,4.04),rand(1.56,3.68),[violet,haze,far],bone)
    # A pin-prick harbour under the sound road.
    frame('smoke_and_citadel')
    for side in sides:
        for i in range(7):
            x=side*(5.32+i*1.34)
            h=rand(.83,1.72)
            wall(x,11.4,h-.86,1.32,1.06,3.61,4)
            spire((x,11.46,h-.96),rand(.482,1.06),bone,pick([teal,slate,cherry]))
    for j in range(3):
        for i in range(7):
            x=(i-3)*.51+rand(-.12,.07)
            y=13.31-j*.66
            z=-.77-.17*j
            block('Harbour house',(x,y,z),(.47,.37,.74),pick([stone,peach,bone]))
            barrel('Harbour roof',(x,y,z+.51),.409,.41,pick([teal,rosewood,slate]),n=4,end=.012)
            block('Hearth',(x,y-.207,z+.058),(.155,.061,.25),fire)
    for x in [-1.16,.72]:
        spire((x,12.11,-.33),.656,stone,cherry)
    frame('river_gorge')
    water=col('Cataract','1e7789',.18)
    block('Reflecting estuary',(0,6.4,-1.404),(27,12,.24),water)
    for i in range(156):
        block('Gold on the river',(rand(-6.44,6.44),rand(2,12),-1.271),
              (rand(.09,.69),.052,.016),pick([blue,blue,jade,glint,aqua]))
    for s in sides:
        for i in range(17):
            q=V((s*rand(4.5,14),rand(4.54,9.95),-.89))
            barrel('Basalt buttress',q,rand(.53,1.25),rand(1.46,4.18),pick([slate,haze,wood,violet]),n=6,end=rand(.39,.88))
    # The two aqueducts flank the only moving span.
    frame('royal_viaduct')
    for side in sides:
        for j in range(4):
            x=side*(2.463+j*2.72)
            wall(x,5.03,1.41,.594,1.53,2.91,6)
            arch((x+side*1.36,5.03,.308),1.08,1.03,1.457,.263,11)
            wall(x+side*1.36,5.03,1.78,2.633,1.54,.351,1)
        for i in range(3):
            x=side*(5.4+i*4.17)
            wall(x,5.94,3.984,1.29,1.63,4.52,9)
            for a in [-1,0,1]:
                block('Crenel',(x+a*.482,5.88,4.176),(.289,1.53,.407),stone,.042)
            flag((x,5.006,3.018),.826,1.675,cherry if side<0 else teal)
            for t in sides:
                barrel('Corner',(x+t*.556,5.06,2.73),.094,2.406,bronze,n=8)
            spire((x-.734*side,6.85,1.51),1.347,stone,teal if side<0 else cherry)
    frame('surveyor_balconies')
    for side in sides:
        for q in range(3):
            x=side*(9.853+q*2.594)
            wall(x,2.72,4.97,1.182,1.93,5.25,10)
            arch((x+side*1.304,2.72,3.186),.823,1.537,1.815,.23,9)
            for t in sides:
                a=x+t*.469
                barrel('Column',(a,1.681,2.832),.141,5.26,navy,n=9)
                for z in [.32,.48,2.55,2.712,4.55,4.789]:
                    barrel('Collar',(a,1.681,z),.194,.071,brass,n=9)
            flag((x,1.594,3.518),.781,1.682,cherry if side>0 else teal)
            lantern((x,1.305,2.352),.87)
    for s in sides:
        wall(9.53*s,2.135,.003,13.58,4.598,1.91,4)
        wall(2.42*s,1.542,.003,1.39,3.177,1.91,4)
    wall(0,1.365,.006,3.738,2.874,.41,1)
    for s in sides:
        wall(.14+1.585*s,4.41,.77,.963,2.52,2.17,4)
        wall(3.393*s,.719,.001,1.348,1.86,.609,2)
    block('Run under the drawbridge',(.14,4.41,.354),(2.342,2.43,.178),water)
    for i in range(67):
        block('Reflected sky',(rand(-.913,1.223),rand(3.238,5.618),.452),
              (rand(.087,.382),.037,.013),pick([blue,jade,aqua,glint]))
    # Copper sill, then the little waterfalls break into fine spray.
    block('Overflow staff',(.14,3.193,.394),(3.986,.198,.102),gold)
    for i in range(23):
        x=-1.765+i*.173
        y=2.973+rand(-.078,.051)
        line('Runnel',(x,3.083,.476),(x,y,.054),.048,pick([blue,jade,aqua]),6)
    for s in sides:
        for i in range(7):
            x=s*(2.79+i*.918)
            block('Viaduct coping',(x,5.087,1.824),(.893,.91,.071),pick([bone,stone]),.011)
            barrel('Pilaster',(x,5.173,2.048),.094,.438,rosewood,n=7)
            barrel('Finial',(x,5.173,2.283),.132,.068,glint,n=8)
        line('Guide rail',(s*2.772,5.173,2.17),(s*8.301,5.173,2.17),.036,brass,5)
        for i in range(12):
            x=s*(8.063+i*.422)
            h=rand(.541,1.49)
            q=V((x,4.398,1.731))
            line('Cypress trunk',q,q+Z*h,.068,walnut,6)
            for j in range(3):
                barrel('Cypress',q+Z*h*(.51+.247*j),h*(.295-.071*j),.58*h,pick([teal,pine,jade]),n=6,end=.019)
        for i in range(9):
            x=s*(4.861+i*.532)
            z=1.893+.283*cos(i*1.763)
            for j in range(3):
                q=V((x+.177*cos(j*2.38),4.173,z-.237*j))
                ball('Hanging laurel',q,(.247,.18,.242),pick([pine,sage,teal]),7)
            ball('Berry',q-Y*.15,.075,peach,6)
        for i in range(6):
            p=V((s*(9.441+i*.81),.2,.055))
            for j in range(9):
                q=p+X*rand(-.373,.293)+Y*rand(-.21,.394)+Z*rand(.311,1.116)
                line('Bay leaf',p,q,.084,pick([pine,jade,sage]),4,.008)
                if j%3==0: rose(q,.084,5,pick([wax,pearl]))
        for i in range(18):
            block('Sill tile',(s*(3.155+i*.667),.202,.028),(.64,.374,.041),pick(tiles),.009)
    for i in range(12):
        x=(i-5.5)*.65
        if abs(x)<1.97: continue
        block('Back parapet',(x,9.609,.443),(.629,.431,.528),pick(tiles))
        block('Promenade',(x,9.61,.749),(.634,.48,.082),bone)
    for i in range(13):
        x=(i-6)*.649
        if abs(x)<1.92: continue
        barrel('Town pine',(x,10.24,1.042),.329,rand(.756,1.116),pine,n=6,end=.012)
    for i in range(13):
        x=-2.0+.356*i
        p=V((x,8.881,-1.58))
        barrel('Bank',p,rand(.285,.728),rand(1.14,2.29),slate,n=6,end=.278)
    for i in range(11):
        x=-1.878+i*.407
        block('Blue splash',(x,3.091,.406),(.394,.207,.712),pick([jade,teal,blue]),.041)
        block('Mist',(x,2.929,.528),(.171,.118,rand(.059,.677)),aqua,.024)


def sir_static():
    fitted('sir-static',True)
    dark=col('Badger stripe','202433')
    grey=col('Quarried granite','78808a')
    # Splayed granite sabatons and a single split surcoat.
    for s in sides:
        p=V((s*.508,0,0))
        barrel('Greave',p+.485*Z,.258,.903,steel,n=9,end=.312)
        ball('Toe',p+.201*Z-.192*Y,(.392,.561,.208),navy,11)
        barrel('Heel band',p+.472*Z,.301,.121,gold,n=10)
        ball('Knee',p+.692*Z-.186*Y,(.231,.21,.216),silver,9)
        block('Surcoat',p*.55+Z*.961-Y*.502,(.564,.119,.692),cherry if s<0 else blue,.033)
    ball('Breastplate',(0,.12,1.215),(.817,.67,.849),steel,15)
    for i in range(3):
        barrel('Gorget',(0,.073,1.824-i*.109),.708-i*.022,.086,brass if i==0 else navy,n=15)
    for s in sides:
        ball('Pauldron',(s*.844,.011,1.614),(.476,.575,.388),silver,12,(0,s*.231,0))
        barrel('Armour rings',(s*.962,0,1.361),.343,.117,gold,n=11)
        ball('Gauntlet',(s*1.016,-.187,1.155),(.298,.364,.305),steel,11)
        ball('Ear',(s*.659,.013,2.906),(.236,.221,.25),grey,12)
        ball('Ear black',(s*.659,-.121,2.899),(.143,.163,.148),night,9)
    p=V((0,-.022,2.374))
    ball('Granite badger',p,(.818,.675,.73),grey,19)
    for s in sides:
        ball('Malar stripe',pnt(p,s*.389,.08,.427),(.276,.249,.602),dark,14,(-asin(S),-s*.343,0))
        ball('Ivory cheek',pnt(p,s*.603,-.053,.369),(.224,.194,.34),vellum,12,tilt)
    ball('White blaze',pnt(p,0,.078,.487),(.228,.224,.554),pearl,14,tilt)
    eyes(pnt(p,0,.126,.671),.353,.183,blue)
    for s in sides:
        line('Stern brow',pnt(p,s*.208,.328,.753),pnt(p,s*.556,.401,.64),.078,night,7,.043)
    q=pnt(p,0,-.139,.719)
    ball('Chisel muzzle',q,(.454,.343,.26),vellum,14,tilt)
    ball('Snout',pnt(q,0,.048,.309),(.197,.121,.124),dark,12,tilt)
    smile(pnt(q,0,-.102,.291),.242,.055)
    ball('Helm',(0,.072,2.958),(.765,.661,.295),steel,14)
    arc('Helm brim',(0,-.03,2.978),.743,.067,gold,pi,tau,n=19,h=.64)
    sweep('Plume',[(0,0,3.186),(-.218,.068,3.336),(-.635,.174,3.293),(-1.035,.208,2.961)],
          [.083,.174,.128,.021],wax,8)
    crest((-.995,-.59,1.359),.571,navy)
    crest((0,-.561,1.386),.282,cherry)
    block('Shield grip',(1.056,-.325,1.25),(.166,.271,.867),bronze,.033)
    # The stone blade stays pointed even when the far hinge drops.
    for k,(d,m) in enumerate([(1,wood),(.918,bone)]):
        q=V((.853,-.683-k*.075,1.149))
        v=[q+d*(x*X+z*U) for x,z in [(-.642,-.152),(.21,-.152),(.21,-.357),(.692,0),(.21,.357),(.21,.152),(-.642,.152)]]
        mesh('Chipped arrow',v,[tuple(range(7))],m)
    for i in range(3):
        block('Route notch',(.483+i*.175,-.797,1.151),(.059,.052,.186),slate,r=tilt)


def biff():
    fitted('biff-the-hummingbird',True)
    p=V((-.212,0,.759))
    for i in range(3):
        a=.177*i
        line('Tail',p+Z*.027,p+X*(-.617+a)+Y*.29-Z*.722,.139,jade if i==1 else teal,7,.033)
    for s in sides:
        for k in range(5):
            q=p+X*(s*(.915-.045*k)+.143)+Z*(1.171-.185*k)+Y*(.053*k)
            a=p+X*s*.205+.103*Z
            line('Feather',a,q,.161,[aqua,jade,teal,blue,navy][k],8,.082)
            line('Quill',a-Y*.077,q-Y*.024,.015,glint,4)
    ball('Breast',p,(.377,.361,.547),teal,15,(0,.472,0))
    ball('Gorget',p-Y*.213+Z*.019,(.298,.216,.377),wax,11,tilt)
    q=p+X*.237+Z*.562-Y*.061
    ball('Crown',q,(.433,.386,.394),jade,15)
    eyes(pnt(q,.099,.048,.285),.199,.155,teal)
    line('Beak',pnt(q,.235,-.071,.346),pnt(q,.949,.025,.461),.071,night,8,.009)
    for s in sides:
        barrel('Hourglass cap',pnt(p,0,-.115+.169*s,.468),.171,.04,glint,n=8)
        line('Glass',pnt(p,0,-.115+.169*s,.468),pnt(p,0,-.115,.468),.132,aqua,8,.019)


def velvet():
    fitted('the-black-hole',True)
    coat=col('Soft black','252037')
    p=V((0,0,1.293))
    for s in sides:
        ball('Pearly foot',(s*.512,-.22,.193),(.233,.35,.181),pearl,13)
        ball('Toe',(s*.591,-.485,.189),(.169,.154,.14),vellum,9)
    ball('Velvet sphere',p,(1.236,.889,1.141),coat,25)
    q=pnt(p,0,.196,.765)
    eyes(q,.452,.396,blue)
    for s in sides:
        arc('Worried brow',pnt(p,s*.478,.57,.716),.227,.044,slate,.257,2.71,X,U,10,.093)
        ball('Rouge',pnt(p,s*.776,-.161,.722),(.153,.038,.069),cherry,8,tilt)
        ball('Mitt',pnt(p,s*1.041,-.341,.463),(.232,.256,.241),slate,11,tilt)
    ball('Crescent',pnt(p,0,-.334,.839),(.41,.058,.16),ink,13,tilt)
    arc('Lower lip',pnt(p,0,-.29,.878),.428,.021,silver,pi,tau,X,U,16,.167)
    frame('keeper_badge',(5.462,2.343,1.381),cue='phase',value='proven',effect='reveal')
    for s in sides:
        line('Ribbon',(s*.088,0,0),(s*.152,0,-.485),.093,peach,4)
    crest((0,0,0),.326,teal,6)
    fitted('the-lost',True)
    for i in range(8):
        x=(i-3.5)*.244+.076
        h=.447+.721*cos(x*1.152)
        z=.152+.102*cos(x*6)
        block('Torn valley',(x,.047*sin(i*1.4),z+h*.46),(.264,.113,h),silver,r=(0,.071*cos(i),0))
        line('Tattered hem',(x,0,z+.041),(x-.071,0,z-.192),.128,vellum,4,.009)
    for s in sides:
        ball('Lost eye',(s*.238+.079,-.151,.738),(.077,.057,.162),ink,9)


def drawbridge():
    fitted('distant-drawbridge')
    for s in sides:
        x=s*1.585
        wall(x,0,1.235,.629,1.317,1.253,3)
        for a in sides:
            barrel('Trunnion',(x,.646*a,1.455),.137,.563,navy,n=8)
            barrel('Gilt finial',(x,.646*a,1.746),.172,.132,gold,n=8)
        lantern((x,-.636,1.996),.602)
    for side in sides:
        for k in range(3):
            block('Black iron joint',(side*1.585,-.662,.277+k*.336),(.346,.063,.209),navy,.02)
            ball('Rivet',(side*1.585,-.704,.281+k*.336),.064,gold,6)
    block('Near abutment',(-1.086,0,1.093),(.739,1.306,.232),stone,.032)
    # Moving timber is an independent hinged extension of the map.
    frame('far_leaf',(-.615,4.41,1.873),cue='cut',value='true',effect='turn',by=-.739,
          replaceWith='spec007:PROP-distant-drawbridge')
    for i in range(9):
        block('Drawbridge sleeper',(.114+i*.232,0,0),(.223,1.271,.189),pick(cedar),.022)
    for s in sides:
        block('Strap',(1.041,.624*s,.02),(2.103,.083,.139),brass,.014)
        for j in range(5):
            barrel('Stanchion',(.042+j*.481,.595*s,.246),.04,.401,wood,n=6)
        line('Handrail',(.011,.595*s,.46),(2.023,.595*s,.46),.046,glint,6)
    for i in range(4):
        x=.03+i*.505
        line('Cross brace',(x,-.662,.40),(x+.46,-.662,.056),.037,rosewood,6)
        line('Cross brace',(x+.46,-.662,.40),(x,-.662,.056),.037,rosewood,6)
        ball('Bolt',(x,-.67,.452),.069,brass,7)
    barrel('Pivot',(0,-.724,0),.17,.21,bronze,Y,9)
    barrel('Pivot jewel',(0,-.846,0),.106,.079,wax,Y,9)
    frame('taut_chains',(.14,4.41,.77),cue='cut',value='true',effect='retire',
          replaceWith='spec007:PROP-distant-drawbridge')
    for j in sides:
        for s in sides:
            a=V((s*1.568,j*.625,1.988))
            b=V((s*.122,j*.625,1.167))
            line('Main cable',a,b,.041,navy,6)
            for k in range(1,7):
                ball('Brass link',a.lerp(b,k/7),.054,brass,6)
    frame('span_lamp',(.151,3.46,2.437),cue='cut',value='true',effect='reveal')
    for s in sides:
        line('Crossed timbers',(-.321,0,s*.334),(.321,0,-s*.334),.089,wax,7)
    # This needle moves only on a measured successful reinstallation.
    fitted('recovery-semaphore')
    barrel('Mast',(0,0,.992),.103,1.984,navy,n=8)
    for i in range(7):
        barrel('Band',(0,0,.211+i*.247),.133,.078,gold,n=8)
    crest((0,-.111,1.781),.301,blue)
    frame('return_signal',(2.58,2.573,2.341),cue='recovered',value='true',effect='turn',by=1.295)
    line('Signal',(-.223,0,0),(.681,0,0),.083,gold,7)
    ball('Counterweight',(-.231,0,0),.119,bronze,8)
    block('Semaphore blade',(.519,0,0),(.389,.133,.264),jade,.036)
    block('Stripe',(.56,-.079,0),(.078,.037,.264),pearl)
    barrel('Bearing',(0,-.127,0),.134,.096,fire,F,10)
    fitted('floating-causeway')
    for i in range(9):
        p=V(((i-4)*.332,0,.318+.124*cos(i*.834)))
        barrel('Cork float',p,.152,.871,wood,Y,9)
        block('Plank',p+.153*Z,(.294,.891,.105),pick(cedar),.018)
        barrel('Lashing',p-.391*Y,.153,.064,glint,Y,10)
    fitted('probe-tether-reel')
    for s in sides:
        barrel('Tether flange',(0,.22*s,.655),.486,.082,brass,Y,16)
    barrel('Tether',(0,0,.655),.426,.39,teal,Y,16)
    crest((0,-.318,.655),.375,navy)
    frame('pinned_packet',(.11,.268,.808))
    packet((0,0,0),1.272)


def accessories():
    fitted('knights-road-plinth')
    wall(0,0,.587,1.981,.874,.571,1)
    block('Highway marker',(0,0,.768),(.231,.223,.817),walnut,.043)
    for i,m in enumerate((bronze,bone)):
        p=V((0,-.062*i,.93))
        mesh('Right arrow',[p+x*X+z*U for x,z in [(-1.147,-.19),(.658,-.19),(.658,-.38),
             (1.169,0),(.658,.38),(.658,.19),(-1.147,.19)]],[tuple(range(7))],m)
    for i in range(3):
        line('Arrow groove',(-.761+i*.39,-.133,.808),(-.493+i*.39,-.133,1.031),.036,slate)
    fitted('heartbeat-escapement')
    for i,r in enumerate([.58,.426]):
        q=V((-.389+i*.868,0,.676+i*.426))
        toothwheel(q,r)
        line('Slow hand',q+F*.344,q+F*.344+U*.401+X*(.15-i*.328),.032,fire)
    fitted('discard-funnel')
    for z,r,end,h,m in [(.164,.389,.312,.316,brass),(.57,.312,1.102,.585,slate),(.917,1.128,1.123,.113,bone),(.982,.933,.93,.022,ink)]:
        barrel('Stone funnel',(0,0,z),r,h,m,n=20,end=end).scale.y=.559
    for s in sides:
        sweep('Narrow bypass',[(s*.46,.49,1.047),(s*1.106,.269,1.141),(s*1.125,-.184,.899),(s*.754,-.433,.371)],
              .076,brass)
    frame('paper_boat',(4.74,.421,.541),nearby='spec007:PROP-discard-funnel',size=[1.49,.935])
    for s in sides:
        mesh('Wet vellum',[(0,-.035,.103),(s*.47,-.034,.184),(s*.256,-.144,-.101),(0,-.164,-.112)],
             [(0,1,2,3)],pearl if s<0 else bone)
    mesh('Sail',[(-.21,0,.11),(.21,0,.11),(.036,0,.449)],[(0,1,2)],vellum)
    fitted('host-milestone')
    block('Slate spike',(0,0,.973),(.755,.49,1.938),slate,.081)
    crest((0,-.288,1.51),.311)
    for i in range(3):
        block('Inscription',(0,-.251,.816-.157*i),(.493,.033,.048),bone)
    fitted('surveyors-spur-clamp')
    for s in sides:
        line('Survey caliper',(0,0,.882),(.445*s,0,.113),.091,bronze)
        line('Jaw',(.445*s,0,.113),(.261*s,0,.102),.083,silver)
    crest((0,-.161,.873),.207)
    fitted('serial-prayer-wheel')
    for s in sides:
        barrel('Post',(1.117*s,0,1.351),.105,2.69,navy,n=8)
        for z in [.167,1.338,2.527]:
            barrel('Index collar',(1.117*s,0,z),.158,.109,gold,n=10)
    for i in range(4):
        p=V((0,0,.439+i*.575))
        barrel('Negotiation reel',p,.929,.557,[teal,rosewood,navy,teal][i],n=18).scale.y=.74
        barrel('Catch',p+Z*.251,.961,.083,brass,n=18).scale.y=.748
        for j in range(-2,3):
            q=p+X*.304*j-Y*(.667-.036*j*j)
            block('Indexed tablet',q,(.182,.055,.201),vellum if i==j+1 else copper,.022,(0,0,j*.274))
    toothwheel((0,-.612,1.354),.793,gold,16)
    line('Crank arm',(.016,-.927,1.448),(.614,-.927,1.01),.069,glint,6)
    barrel('Crank grip',(.617,-.949,1.017),.105,.224,rosewood,Y,9)
    fitted('pppoe-bundle-belt')
    barrel('Packet roll',(0,0,.452),.399,1.972,vellum,X,15)
    for i in range(8):
        barrel('Cinch',((i-3.5)*.224,0,.452),.423,.143,rosewood,X,14)
        ball('Stud',((i-3.5)*.224,-.399,.546),.057,gold,6)
    fitted('detour-tracing-slate')
    card((0,.121,.591),2.649,.826,teal)
    for s in sides:
        barrel('Offset hinge',(s*1.244,0,.583),.081,1.024,brass,n=8)


def road():
    marks((2.14,-1.38),{
        'bridge':(-2.556,-1.331,588,510,.134,3.555,1.079,3.87,4.216),
        'knight':(-7.793,-1.054,161,510,-6.72,3.31,2.199,2.974,3.107),
        'biff':(-4.42,-1.359,379,510,-3.36,3.69,2.872,2.023,2.006),
        'hole':(2.89,-1.286,822,510,4.53,3.17,2.062,2.557,2.27),
        'wheel':(8.25,-1.115,1081,510,7.67,2.66,1.95,2.518,2.78)
    },mounts)
    high_country()
    frame('landings')
    for key in mounts:
        if key in ['spec007:MODEL-the-lost','spec007:MODEL-biff-the-hummingbird','spec007:PROP-distant-drawbridge']:
            continue
        pad(key.split('-',1)[1],key.startswith('spec007:MODEL'),navy)
    sir_static()
    biff()
    velvet()
    drawbridge()
    accessories()
    promenade('map')
