# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""W11. A slate avalanche on the high road. Original artwork CC BY 4.0."""
from carving import *

indigo=col('Winter blue','24588b')
snow=col('Fresh snow','d5eff2',.13,.17)

def fir(p,k):
    barrel('Pine stem',p+Z*.38*k,.049*k,.76*k,bark,n=6)
    for i in range(3):
        barrel('High fir',p+Z*(.36+.193*i)*k,(.235-.041*i)*k,.441*k,pick([pine,fern,jade]),n=8,end=.005)
    if k>1.45:
        barrel('Frost',p+Z*.886*k,.065*k,.164*k,snow,n=7,end=.001)

def peaks():
    frame('glacier')
    sky=col('Glacier sky','70c2d7',.04,.29)
    block('Morning',(0,19,-2),(38,1,26),sky)
    for i in range(33):
        p=at(ran(-14,14),ran(-114,169),17)
        ball('Cloud',p,(ran(.81,2.37),.46,ran(.12,.47)),pick([snow,silver,silk]),7)
    barrel('Winter sun',at(-4.88,49,16.24),.756,.03,glow,F,32)
    for i in range(-6,7):
        x=2.638*i+ran(-.46,.46)
        p=at(x,ran(-12,142) if i!=-2 else 146,14.34)
        a=V((2.55,0,-5.46))
        b=V((-2.34,0,-5.46))
        for j in range(7):
            v=a.lerp(b,j/7)+F*ran(0,.78)
            w=a.lerp(b,(j+1)/7)+F*ran(0,.78)
            mesh('Stone crag',[p,p+v,p+w],[(0,1,2)],pick([aqua,indigo,surf]))
            mesh('Snow line',[p+F*.204,p+v*ran(.12,.28)+F*.242,p+w*ran(.18,.27)+F*.239],[(0,1,2)],snow if j>2 else silver)
    for i in range(48):
        x=ran(-15.2,15.2)
        fir(at(x,ran(203,267),11),ran(1.1,2.8))
    # A torrent behind the two trail heads. Keep the far sky at 14m+.
    frame('torrent')
    for i in range(16):
        x=-2+i*.317
        z=ran(1.72,2.38)
        p=V((x,10,z))
        sweep('Waterfall',[p+Y*1.13,p,p-Z*.44-Y*.41,p-Z*3.92-Y*.63],.269,pick([aqua,surf,indigo]),6)
        line('Streak',p-Z*.65-Y*.727,p-Z*ran(2,3.35)-Y*.891,.023,silk,5)
    for i in range(23):
        p=V((ran(-2,3),ran(5,8),ran(.06,.47)))
        ball('Spindrift',p,(.33,.46,.24),pick([snow,silver,surf]),7)

def walls():
    frame('ravine')
    for s in sides:
        for i in range(13):
            x=s*(2.636+i*1.032)
            h=ran(2.29,3.14)+.25*i
            if s<0 and i in (2,3):h=1.653
            for j in range(5):
                p=V((x,7.732+ran(-.22,.21),h*(j+.5)/5))
                barrel('Sloping stratum',p,ran(.81,1.27),h*.238,pick(stone),n=7,end=ran(.67,1.273))
            if i%2==0:fir((p+Z*(h*.11)),ran(.91,1.874))
        for i in range(6):
            x=s*(10.09+i*1.215)
            h=ran(2.81,4.63)
            y=1.59+ran(-1,1)
            p=V((x,y,0))
            for j in range(8):
                q=p+Z*(j+.5)*h/8
                barrel('Folded stone',q,ran(.46,.96),h*.157,pick(stone),n=6,end=ran(.67,1.13))
            fir(p+Z*h,ran(1.55,2.27))
            for j in range(4):tuft(p-Y*.73+X*.126*j,1.56)
        for i in range(14):
            p=V((s*ran(9.24,14.76),ran(-3.851,.04),0))
            ball('Talus',p,(.796,.431,.537),pick(stone),7)
            tuft(p+Y*.237,1.227,[fern,moss,pine])
        for i in range(4):
            p=V((s*(9.48+i*1.73),-.47,0))
            barrel('Trail marker',p+Z*.637,.133,1.274,cedar,n=8)
            for j in range(3):
                barrel('Binding',p+Z*(.885+.087*j),.159,.069,cream,n=8)
            lantern(p+Z*1.517)
            sweep('Rope',[p+Z,p+X*.89*s+Z*.648,p+X*1.73*s+Z],.052,wood,6)
    frame('ledge')
    for i in range(24):
        p=V((-11.5+i,-1.34,.018))
        for s in sides:
            line('Trail arrow',p-X*.239+Y*.387*s,p+X*.186,.044,brass,4,.021)
    for s in sides:
        for i in range(22):
            x=s*ran(6.15,13.5)
            y=ran(4.279,6.357)
            p=at(x,ran(52,115),y)
            for j in range(6):
                blade(p+X*j*.049,U*ran(.031,.467)+X*ran(-.219,.219),.081,pick([bud,moss,pine]))
    for s in sides:
        for i in range(35):
            x=s*ran(9.36,15.353)
            p=at(x,ran(147,363),.15)
            color=pick([bud,lilac,cream])
            stem=p-U*.503
            line('Stem',p,stem,.027,fern,5)
            blade(stem,X*.203+U*.321,.061,moss)
            for j in range(5):
                blade(p,(X*sin(j*tau/5)+U*cos(j*tau/5))*.164,.073,color)
            ball('Mountain gentian',p,.057,gleam,6)

def crossing():
    frame('trail_ends')
    # Both halves of the suspended road turn about the remaining bolts.
    for s in sides:
        x=.119+s*1.982
        p=at(x,114,5.917)
        line('Cliff post',p-Z*1.383,p+Z*.63,.118,bark)
        ball('Finial',p+Z*.62,.162,gold,8)
        for j in range(4):
            barrel('Brass sleeve',p+Z*(.213+.075*j),.132,.056,brass,n=9)
    for s in sides:
        p=at(.119+s*1.982,114,5.917)
        frame('cut_'+('west' if s<0 else 'east'),p,cue='slide',value='true',effect='turn',by=s*.643)
        for i in range(6):
            q=-s*X*(.159+i*.323)
            block('Bridge timber',q,(.298,.74,.136),wood if i%2 else cedar,.033)
            for j in sides:barrel('Nail',q+Y*j*.248+Z*.067,.038,.039,brass,n=5)
            line('Hanger',q-Y*.245,q-Y*.245+Z*.455,.029,cream,5)
        for j in sides:
            line('Stay',Y*j*.285+Z*.41,-s*X*1.952+Y*j*.285+Z*.41,.037,wood)
    for i,(key,level) in enumerate([('X',104),('Y',172),('Z',221)]):
        p=at(.438,level,5.641)
        frame('trail_'+key,p)
        if i:
            sweep('Emergency route',[X*x-U*(1-abs(x)/2)*.128 for x in (-2,-1,0,1,2)],.122,bark)
            sweep('Snow lip',[X*x+U*(abs(x)/2)*.128 for x in (-2,-1,0,1,2)],.051,silver)
        q=disk(X*(2.585 if i==2 else 2.246)+F*1.701,.286,night)
        carve(q,key,.266)
        frame('trail_light_'+key,p+F*.119,cue='trail'+key.lower(),value='true',effect='reveal')
        line('Installed',-X*1.614+U*.055,X*1.713+U*.055,.058,turquoise)
        for j in range(-3,4):ball('Lantern',X*j*.431+U*.064,.093,glow,6)
    frame('caught_packs',at(.428,117,4.453),cue='slide',value='true',effect='raise',by=-.558)
    for s in sides:
        p=X*.323*s
        block('Supply bundle',p,(.563,.356,.531),jade if s<0 else apricot,.073,tilt)
        block('Flap',p+U*.132+F*.171,(.572,.113,.216),cream,.046,tilt)
        block('Strap',p+F*.19,(.105,.157,.525),bark,.028,tilt)
        barrel('Buckle',p+F*.286,.094,.054,gold,F,7)
    frame('party_packet',at(-1.49,322,.66),cue='route',value='Y',effect='across',by=1.569)
    # A closed brass holder moves along the guide only on party.lookup.
    # The packet stays absent from the pass until the lookup is disclosed.
    card(ZERO,1.79,.877,indigo)
    seal(F*.142,.326,ink)
    for s in sides:
        for j in range(3):line('Wing',X*s*.386+U*(j-1)*.17+F*.181,X*s*(.618+.071*j)+U*(j-1)*.17+F*.181,.041,gleam,5)
    frame('party_window',at(.079,322,.66)+F*.339,cue='route',value='Y',effect='reveal')
    packet(ZERO,1.058,indigo)
    frame('safe_boundary',at(4.69,319,.921),cue='sealed',value='true',effect='reveal')
    seal(ZERO,.291,jade)
    frame('trail_chart',at(.225,263,1.455))
    p=disk(ZERO,.414,pine)
    for i in range(6):
        a=i*pi/3
        v=cos(a)*X+sin(a)*U
        line('Rose',p+v*.138,p+v*.33,.033,gleam,4,.01)
    needle(p,.753,.292)

def eddie():
    fit('eddie-the-eigrp-kangaroo',True)
    sweep('Tail',[(.153,.13,.734),(.689,.241,.236),(1.102,.154,.134),(1.437,.069,.412)],
          [.321,.214,.133,.029],wood,10)
    for s in sides:
        ball('Haunch',(s*.468,.115,.684),(.384,.431,.612),wood,11)
        ball('Foot',(s*.453,-.217,.164),(.293,.641,.172),peach,10)
        q=V((s*.197,0,2.302))
        v=V((.332*s,.122,.758))
        blade(q,v,.222,wood)
        blade(q+F*.071,.938*v,.105,peach)
    ball('Coat',(0,.054,1.118),(.629,.557,.899),apricot,15)
    ball('Pouch',(0,-.389,.893),(.498,.359,.511),peach,12)
    for s in sides:
        p=disk((s*.236,-.731,1.002),.217,indigo)
        needle(p,s*.67,.163)
        sweep('Forearm',[(s*.404,0,1.637),(s*.696,-.34,1.488),(s*.365,-.55,1.164)],
              [.181,.146,.114],wood,8)
        ball('Paw',(s*.347,-.587,1.156),(.117,.114,.13),peach,8)
    arc('Scarf',(0,0,1.694),.417,.108,jade,n=19)
    blade((-.441,0,1.747),V((-.65,0,-.234)),.142,jade)
    ball('Kangaroo',(0,-.169,2.009),(.521,.456,.533),wood,14)
    eyes((-.028,-.563,2.267),.229,.223,.041)
    ball('Muzzle',(.102,-.563,1.914),(.357,.279,.237),peach,12)
    ball('Nose',(.121,-.811,2.073),(.149,.087,.095),root,9)
    smile((.119,-.831,1.959),.162)


def fox():
    fit('felix-the-feasible-fox',True)
    sweep('Angular tail',[(-.149,.12,.452),(-1.119,.067,.328),(-1.206,.117,.985),(-.872,.149,1.731)],
          [.259,.331,.35,.04],indigo,9)
    line('White brush',(-1.103,.119,1.214),(-.872,.149,1.731),.248,pearl,8,.027)
    ball('Crouch',(-.048,0,.684),(.896,.507,.509),indigo,12)
    for i in sides:
        ball('White sock',(.652+i*.31,-.359,.18),(.226,.286,.173),pearl,9)
        v=V((.618*i+.569,0,2.241))
        q=V((.37*i+.569,0,1.311))
        blade(q,v-q,.317,indigo)
        blade(q+F*.144,(v-q)*.878,.137,peach)
    ball('Fox',(.533,-.111,1.336),(.688,.569,.564),indigo,14)
    for i in sides:
        ball('Cheek',(.571+i*.296,-.518,1.199),(.399,.273,.223),pearl,10)
    eyes((.547,-.591,1.576),.262,.229,.032)
    ball('Snout',(.577,-.771,1.292),(.171,.11,.122),coal,9)

def sloth():
    fit('sia-the-frozen-sloth',True)
    sweep('Overhanging branch',[(-1.123,.26,2.096),(-.672,.02,1.834),(.424,.138,1.931),(1.171,.046,1.802)],
          [.11,.19,.123,.061],root)
    ball('Glacier coat',(0,.164,.917),(.812,.549,.867),aqua,13)
    for s in sides:
        sweep('Curled arm',[(s*.436,0,.294),(s*.919,0,.54),(s*.724,-.011,1.802)],
              [.279,.225,.146],surf,9)
        for i in range(3):
            p=V(((.622+.129*i)*s,0,1.921))
            sweep('Ice claw',[p+Y*.083,p+Z*.104,p-Y*.239,p-Y*.353-Z*(.233+.094*i)],
                  [.055,.072,.048,.014],silk,6)
    ball('Frost hood',(0,-.384,1.145),(.646,.373,.493),snow,14)
    for s in sides:
        p=V((s*.29,-.697,1.306))
        ball('Mask',p,(.225,.099,.17),indigo,9,tilt)
        sweep('Dreaming eye',[p+F*.109+X*i*.055-U*.017*i*i for i in range(-2,3)],.022,ink)
    ball('Nose',(0,-.751,1.234),(.122,.072,.061),ink,8)
    smile((0,-.751,1.106),.156)

def shelter():
    fit('pass-shelter')
    for s in sides:
        block('Roof panel',(s*.718,0,1.661),(1.701,1.521,.086),wine,.028,(0,s*.56,0))
        line('Ridge cord',(0,-.757,2.172),(s*1.411,-.757,1.236),.056,gold)
    block('Tent body',(0,0,.681),(2.551,1.316,1.317),wood)
    for j in range(-1,2):
        p=V((j*.81,-.685,.637))
        block('Door',p,(.664,.083,1.138),ink,.029)
        ball('Waiting traveller',p+Z*.039,(.233,.181,.243),[gold,surf,peach][j],9)
        eyes(p+V((0,-.175,.149)),.097,.079)
        ball('Hood',p+Z*.198,(.263,.224,.118),[wine,jade,indigo][j],8)
        block('Reed threshold',p-Z*.332,(.717,.139,.248),bark,.026)
    fit('memory-cairn')
    for i in range(4):
        oval((.044*(-1)**i,0,.174+.32*i),.559-.068*i,.416,.35,stone[3+i%3],9,.888)
        block('Notch',(-.117,-.409,.217+.311*i),(.376,.089,.088),gold if i==1 else cream)
    near('memory-cairn',(-6.563,1.891,1.05),.983,1.39)
    fit('shelter-status-flag')
    line('Staff',(-.659,0,0),(-.659,0,1.827),.061,cedar)
    mesh('Pennant',[(-.66,0,1.731),(.823,0,1.32),(-.66,0,.787)],[(0,1,2)],gold)
    seal((-.227,-.052,1.302),.186,wine)
    frame('passive_flag',(-5.199,5.449,3.386))
    fit('avalanche-wedge')
    for i in range(5):
        ball('Rockfall',((i-2)*.264,0,.215+.386*(i%2)),(.351,.557,.338),pick(stone),6)
    fit('link-burden-backpack')
    block('Weighted pack',(0,0,.497),(.818,.567,.918),cedar,.107)
    for s in sides:block('Strap',(s*.237,-.258,.487),(.132,.141,.821),gold,.031)
    seal((0,-.277,.496),.17)


def tools():
    fit('quokkas-reply-tree')
    sweep('Messenger tree',[(0,0,.04),(.048,0,.867),(.351,0,1.454),(.862,0,1.993)],
          [.175,.149,.114,.04],wood)
    for s in sides:
        for i in range(3):
            p=V((s*(.906-i*.222),0,1.091+i*.377))
            line('Reply branch',Z*(.618+i*.338),p,.053,wood)
            arc('Unreturned question',p,.161,.042,gold,.16,5.88,u=X,v=U,n=12)
    frame('query',at(1.853,306,1.721))
    for s in sides:
        ball('Quokka ear',(.314*s,0,.283),(.169,.099,.219),wood,10)
        ball('Quokka paw',(.231*s,-.167,-.653),(.163,.152,.11),peach,9)
    ball('Quokka coat',(0,.103,-.418),(.382,.277,.402),wood,11)
    ball('Quokka head',(0,0,0),(.415,.307,.396),peach,12)
    eyes((0,-.287,.128),.187,.164)
    ball('Button nose',(0,-.339,-.016),(.095,.057,.079),ink,7)
    smile((0,-.326,-.115),.157)
    line('Messenger strap',(-.277,-.197,-.29),(.261,-.21,-.586),.056,jade)
    fit('spoke-drawcord')
    for s in sides:
        for j in range(3):
            p=V((s*.893,0,.332+j*.446))
            sweep('Twisted spoke',[Z*.817,p*.633+Z*.22,p],.051,gleam)
            barrel('Sleeve',p,.121,.337,jade,X,n=8)
            barrel('Ferrule',p+X*.129*s,.137,.074,brass,X,n=8)
    seal((0,-.044,.822),.388)
    fit('foxs-altitude-cord')
    p=disk((0,0,.899),.801)
    for j in range(12):
        v=X*cos(tau*j/12)+U*sin(tau*j/12)
        line('Limit',p+v*.537,p+v*.667,.031,gold if j!=3 else scarlet)
    needle(p,.741,.517)
    needle(p,-1.631,.444,surf)
    line('Cord',(.751,-.166,.165),(.751,-.166,1.757),.052,wood)
    line('Slider',(.652,-.166,1.114),(.871,-.166,1.114),.052,scarlet)
    fit('variance-dividers')
    for s in sides:
        line('Divider',(.562*s,0,.038),(0,0,.879),.073,gold,6,.045)
    seal((0,0,.79),.19)
    fit('classic-metric-mill')
    p=disk((0,0,.667),.632,indigo)
    for i in range(3):
        q=p+U*(.322-.31*i)
        line('Counting rod',q-X*.395,q+X*.395,.023,cream)
        for j in range(4):
            ball('Bead',q+X*((j-1.5)*.213),.087,gold if i>=j else surf,7)
    fit('bandwidth-bottleneck')
    for s in sides:
        barrel('Resin neck',(0,0,.673+.251*s),.326 if s<0 else .085,.493,glow if s<0 else aqua,n=9,end=.079 if s<0 else .355)
        barrel('Sill',(0,0,.677+s*.53),.397,.109,brass,n=9)
    fit('frozen-bough')
    p=disk((0,0,.683),.575,indigo)
    needle(p,.612,.483)
    for i in range(8):
        a=tau*i/8
        ball('Hour',p+.394*(X*cos(a)+U*sin(a)),.042,silk,6)
    sweep('Icicle vault',[(-1.091,0,.418),(-.876,0,1.214),(-.162,0,1.568),(.656,0,1.389),(1.109,0,.614)],.133,snow)
    for s in sides:
        for i in range(3):
            p=V((s*(.646+i*.159),0,1.36-i*.195))
            line('Icicle',p,p-Z*(.241+.164*i),.115,silk,6,.01)

def valley():
    marks((.538,-1.493),{
        'eddie':(-1.842,-1.372,502,508,-.854,4.017,2.104,4.291,4.708),
        'hub':(4.143,-1.598,895,508,4.712,2.083,1.093,2.431,1.742),
        'query':(1.856,-1.576,698,508,2.064,2.441,1.354,1.457,1.988),
        'sia':(7.245,-1.493,1092,508,7.918,3.802,1.852,2.324,3.639),
        'compass':(-8.573,-1.63,108,508,-8.279,2.15,1.233,1.926,1.811),
        'abacus':(-5.331,-1.621,305,508,-5.016,1.479,1.084,1.682,1.43),
    },mounts)
    peaks()
    floor('slate')
    walls()
    platforms('slate')
    crossing()
    eddie()
    fox()
    sloth()
    velvet()
    shelter()
    tools()
