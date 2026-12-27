# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Borderlands. Four camera tableaux cut in brass, oak and local stone.
Original room work under CC BY 4.0. No external models or textures added.
Run inside offline Blender with -- W01, W02, W03 or W04. See README.md.
"""
from math import sin, cos, pi, asin, tau, sqrt
from pathlib import Path
from random import Random
import sys
import json

here=Path(__file__).resolve().parent
sys.dont_write_bytecode=True
sys.path.insert(0,str(here.parent/'stage'))
from model import (begin, col, barrel, ball, arc, line, sweep, save, marks, block, light,
                   mesh, frame, V, X, Y, Z, F, U, S, sides)
name=sys.argv[sys.argv.index('--')+1]
mounts=json.loads((here/'mounts.json').read_text())[name]
rng=Random(7300+int(name[1:]))
pick=rng.choice
ran=rng.uniform
scene=begin(name)
tilt=(-asin(S),0,0)
ink=col('River ink','152838')
iron=col('Wrought iron','25434a',.57)
ebony=col('Bog oak','402536')
oak=col('Chestnut heart','773c35')
oaklight=col('Cut chestnut','b36240')
root=col('Roots','4f3c3e')
moss=col('Border moss','37594b')
rock=col('Granite','a39974')
stone=col('Amber limestone','e4ab66')
cream=col('Chalk','eed9ab')
grout=col('Mortar','62454a')
slate=col('Roof slate','385464')
clay=col('Kiln','a44231')
orange=col('Terracotta','de6840')
terracotta=col('Sunlit clay','fd9855')
brass=col('Antique brass','b26a33',.59)
gold=col('Burnished rim','ffc667',.59,.08)
glint=col('Gilt needle','ffe694',.34,.42)
wax=col('Postmark','c23037',.15)
ruby=col('Carmine','942446')
teal=col('Post livery','0f4f58')
jade=col('Green copper','16827b')
sea=col('Eddies','277e87')
foam=col('Spindrift','ade8c6',.21,.25)
paper=col('Letterhead','fff1ba',0,.23)
white=col('Sunlit stroke','fff4cf',0,.72)
fire=col('Lamp','ffcc65',.07,1.32)
lightblue=col('Torrent','41cbb9',.09,.38)
grass=col('Paddocks','879e42')
broom=col('Broom','c2aa46')
leaf=col('Fresh leaves','9fc34f')
pine=col('Pine','276052')
spruce=col('Spruce','398260')
dark=col('Forest','173e3e')
field=col('Loam','696d39')
stones=[col('Limestone '+str(i),code) for i,code in enumerate(
    ('C69264','B48154','A97451','E6AD6D','CE9862','B0805C','D8A276'))]
flags=[col('Paving '+str(i),code) for i,code in enumerate(
    ('987058','A87653','906453','A97356','916050','865744','AC7950'))]
planks=[col('Plank '+str(i),code) for i,code in enumerate(
    ('853e35','955338','b8653e','9b4632','915633','a2593a'))]

def discovery(slug, p, w, h):
    frame('near_'+slug.replace('-','_'), p, nearby='spec007:PROP-'+slug, size=[w,h])

def front(p,x=0,z=0,d=0):
    return V(p)+X*x+U*z+F*d

def rosette(p,r,finish=teal,points=8):
    p=V(p)
    barrel('Rim',p,r,.067,gold,F,24)
    barrel('Enamel',p+F*.044,r*.87,.04,finish,F,24)
    for i in range(points):
        a=tau*i/points
        v=X*cos(a)+U*sin(a)
        line('Sun ray',p+F*.081+v*r*.12,p+F*.081+v*r*(.74 if i%2==0 else .5),
             .105*r,glint,4,.006)
    barrel('Pin',p+F*.093,r*.17,.06,glint,F,8)

def board(p,w,h,m=teal):
    for off,scale,metal in [(0,.09,ink),(.057,.046,gold),(.096,0,m)]:
        block('Scrolled panel',V(p)+F*off,(w+scale,.084,h+scale),metal,.023,tilt)
    for i in sides:
        for j in sides:
            ball('Rose nail',front(p,i*(w/2-.08),j*(h/2-.08),.136),.026,gold,6)

def nqs(p,s=1):
    """The two original payload bytes in a sight window, never a destination."""
    p=V(p)
    board(p,1.09*s,.62*s,ink)
    p+=F*.16
    for a,b in [((-.36,-.185),(-.36,.18)),((-.36,.18),(-.1,-.18)),((-.1,-.18),(-.1,.18)),
                ((.27,-.08),(.431,-.216))]:
        line('NQ punch',front(p,a[0]*s,a[1]*s),front(p,b[0]*s,b[1]*s),.038*s,paper,6)
    arc('Letter Q',p+X*.212*s,.142*s,.039*s,paper,u=X,v=U,n=20,h=.18*s)

def lamp(p,k=1):
    p=V(p)
    for z,r,h,m in [(-.37,.054,.16,gold),(-.26,.164,.084,brass),(-.2,.204,.062,gold),
            (0,.168,.38,fire),(.21,.218,.068,gold),(.274,.17,.091,brass),(.36,.078,.12,gold)]:
        barrel('Lamp housing',p+Z*(z*k),r*k,h*k,m,n=8)
    for a in (0,pi,pi/2,3*pi/2):
        barrel('Corner post',p+.167*k*(X*cos(a)+Y*sin(a)),.018*k,.435*k,iron,n=5)
    light('Lamplight',p, k*.55)

def masonry(x,y,z,w,d,h,n=3,depth=False):
    """Offset courses, bevels and scribed joints. Contact is at z."""
    unit=h/n
    block('Masonry bond',(x,y,z-h*.51),(w-.068,d-.068,h),grout)
    for j in range(n):
        pieces=max(1,round(w/1.13))
        widths=[ran(.85,1.2) for i in range(pieces)]
        cursor=x-w/2
        for q in widths:
            a=w*q/sum(widths)
            block('Dressed stone',(cursor+a/2,y,z-(j+.5)*unit),(a-.018,d,unit-.015),pick(stones),.025)
            cursor+=a
    if depth:
        block('Stone cap',(x,y,z-.068),(w+.17,d+.16,.136),stone,.033)
        block('Sill moulding',(x,y,z-.175),(w+.089,d+.08,.068),oak,.018)

def mount(slug):
    return V(mounts[slug][:3])

def dais(slug):
    """The fitted courses, metal trim and fixed shadow remain under the library root."""
    x,y,z,w,d,h,station=mounts[slug]
    foot=(x,y,z)
    if z>.055:
        height=min(z,.57)
        for a,s,finish in [(1,1,ink),(.83,.975,teal),(.38,.987,brass),(.31,.96,oak),(.19,1,gold),(.135,.978,oaklight)]:
            barrel('Landing trim',(x,y,z-height*a*.5-.025*a),w*.55*s,height*a,finish,n=32).scale.y=d/w
        for k in range(-4,5):
            angle=k*pi/11
            ball('Copper stud',(x+sin(angle)*w*.55*.975,y-cos(angle)*d*.55*.975,z-height*.591),.035,gold,6)
    barrel('Contact inlay',(x,y,z+.003),w*.43,.006,ebony,n=28).scale.y=.78*d/w
    return V(foot)

def ledger(slug, legs=True):
    """Furniture integral to the stage. Conceal only the matching fixture on assembly."""
    key='spec007:PROP-'+slug
    p=mount(key)
    w,d,h=mounts[key][3:6]
    frame('oak_'+slug.replace('-','_'),replaceWith=key)
    top=p+Z*h
    if legs:
        for i in sides:
            for j in sides:
                for r,a,m in [(.061,.85,iron),(.107,.47,oak),(.125,.08,brass)]:
                    barrel('Counter legs',p+X*i*w*.418+Y*j*d*.34+Z*h*.436,r,h*a,m,n=8)
        block('Apron',top-Z*.4*h,(w*.9,d*.75,h*.43),teal,.04)
        for i in range(1,round(w*3)):
            block('Reed',top-Z*.4*h-X*(i/round(w*3)-.5)*w*.9-Y*d*.38,(.054,.04,h*.37),brass)
        rosette(top-Z*.38*h-Y*d*.435,.16)
    for depth,a,m in [(.19,1,oak),(.145,.996,gold),(.084,1.011,oaklight),(.045,.976,oak)]:
        block('Oak table',top-Z*depth*.57,(w*a,d*a,depth),m,.022)
    return top

def fir(p,k,shade=None):
    p=V(p)
    m=shade or pick([spruce,pine,dark,moss])
    line('Tree trunk',p,p+Z*k*.7,.048*k,root,6,.022*k)
    for i in range(3):
        a=.23-i*.038
        barrel('Needle whorl',p+Z*(.36+i*.215)*k,a*k,.441*k,m,n=7,end=.014*k)

def coppice(p,k):
    p=V(p)
    line('Coppice',p,p+Z*k*.84,.078*k,oak,6,.03*k)
    for x,y,z,r,m in [(-.24,.03,.72,.32,spruce),(.23,.062,.78,.33,moss),(.02,0,.97,.39,pine),(-.1,-.18,.96,.27,grass)]:
        q=p+V((x,y,z))*k
        ball('Round oak',q,r*k,m,7)

def garden(p,k):
    p=V(p)
    for _ in range(8):
        a=ran(-.75,.75)
        at=p+X*a*k
        line('Sword leaf',at,at+V((a*.3,ran(-.12,.12),ran(.18,.6)))*k,.058*k,pick((leaf,grass,spruce)),4,.004)
    for _ in range(4):
        pos=p+V((ran(-.65,.65),ran(-.1,.08),ran(.12,.39)))*k
        ball('Wildflower',pos,.06*k,pick([orange,glint,wax,paper]),6)

def cottage(p,k=1,roof=clay,lit=True,details=False):
    p=V(p)
    def c(x,y,z):
        return p+V((x,y,z))*k
    def timber(a,b,r,m):
        line('Timber',c(*a),c(*b),r*k,m,5)
    block('Cottage',c(0,0,.55),(1.64*k,1.20*k,1.1*k),cream,.018*k)
    mesh('Gables',[c(x,y,z) for y in [-.6,.6] for x,z in [(-.82,1.09),(.82,1.09),(0,1.86)]],
        [(0,1,2),(3,5,4),(0,2,5,3),(1,4,5,2)],stone)
    for side in sides:
        block('Gabled tile',c(side*.46,0,1.48),(1.36*k,1.61*k,.132*k),roof,.018*k,(0,.726*side,0))
        timber((0,-.81,1.97),(.99*side,-.81,1.06),.057,oak)
        timber((.78*side,-.633,0),(.78*side,-.633,1.16),.049,oak)
        if details:
            for t in [.2,.44,.68,.92]:
                timber((side*t,-.794,2.004-.896*t),(side*t,.8,2.004-.896*t),.044,terracotta)
    block('Chimney',c(.53,.19,1.73),(.233*k,.28*k,.76*k),oaklight)
    block('Pot',c(.53,.19,2.1),(.29*k,.33*k,.12*k),ink)
    block('Architrave',c(0,-.629,1.08),(1.64*k,.08*k,.1*k),oak)
    block('Door',c(-.3,-.645,.34),(.41*k,.096*k,.68*k),teal,.024*k)
    for x,z in [(.373,.641),(0,1.374)]:
        block('Casement',c(x,-.654,z),(.38*k,.1*k,.383*k),oak)
        block('Light',c(x,-.713,z),(.30*k,.03*k,.30*k),fire if lit else ink)
        if details:
            block('Lead bars',c(x,-.74,z),(.043*k,.031*k,.31*k),oak)
            block('Lead bars',c(x,-.74,z),(.31*k,.031*k,.043*k),oak)

def ribbon(key,points,m):
    verts=[]
    for x,y,z,w in points:
        verts.extend([(x-w/2,y,z),(x+w/2,y,z)])
    mesh(key,verts,[(a,a+1,a+3,a+2) for a in range(0,len(verts)-2,2)],m)

def dawn(sun_x, season):
    """Distant ridge in forced perspective. Sky, peak facets and mist in native geometry."""
    frame('skylight',exposure=.84)
    tints=[('477789','aed6c8','ffd289'),('679fba','c5dbc4','ffdd8d'),
           ('497d95','f4b56d','fbd69b'),('58507b','e78853','ffd278')][season]
    for i in range(39):
        t=min(1,max(0,(i-8)/19))
        a,b,f=(0,1,2*t) if t<.5 else (1,2,t*2-1)
        code=''.join('%02x'%round(int(tints[a][k:k+2],16)*(1-f)+int(tints[b][k:k+2],16)*f) for k in (0,2,4))
        m=col('Twilight',code,0,.58)
        block('Dawn',(0,19,3.8-.264*i),(38,.12,.278),m)
    sun=V((sun_x,17.79,-1.72))
    for r,glow in [(1.02,fire),(.94,white)]:
        barrel('Rising sun',sun,r,.026,glow,F,52)
        sun+=F*.034
    for i in range(28):
        p=V((ran(-14,14),17.28,ran(-2.27,-.27)))
        ball('Cirrus',p,(ran(.24,1.71),.076,ran(.021,.084)),paper if i%2 else white,7)
    frame('ridge')
    for i,tone in enumerate([('a88687','805c71','ffe0ac'),('736075','504d62','d8947a')]):
        lit,dim,snow=[col('Distant peaks',m,0,.18) for m in tone]
        for n in range(12):
            x=n*2.4-13+ran(-.55,.55)
            y=16.8-i*1.53-n*.042
            z=ran(-1.32,-.38)-i*.19
            w=ran(1.3,2.42)
            a,b,c,d=(x-w*1.57,y,-4.3),(x+.4,y-.6,-4.3),(x+w*1.67,y,-4.3),(x,y,z)
            mesh('Peak shoulder',[a,b,d],[(0,1,2)],lit)
            mesh('Peak shade',[b,c,d],[(0,1,2)],dim)
            mesh('Snowline',[(x+u*w,y-.24,z+v) for u,v in [(-.33,-.68),(-.12,-.47),(-.055,-.67),(.04,-.39),(.25,-.52),(0,0)]],
                 [(0,1,2,3,4,5)],snow)
    for i in range(37):
        x=-13+i*.72
        ball('Distant wood',(x,13,-1.96+sin(x*.78)*.34),(1.48,1.2,ran(.78,1.29)),pick([moss,pine,spruce]),8)
    for i in range(61):
        x=ran(-13,13)
        fir((x,12.01,-1.44+sin(x*.75)*.32),ran(.44,1.51))

def promenade(style):
    frame('promenade',exposure=.88)
    block('Roadbed',(0,-3.2,-.24),(32,8.06,.416),grout)
    for j in range(10):
        for i in range(-8,9):
            x=i*1.777+.887*(j%2)
            y=.37-.82*j
            if style=='timber':
                m=pick(planks)
            else:
                m=pick(flags)
            block('Walkable course',(x,y,-.104),(1.756,.804,.204),m,.03)
            if j<5 and abs(i)<7:
                a=ran(-.47,-.1)
                block('Fleck',(x+a,y+ran(-.3,.31),.002),(ran(.09,.37),.023,.004),oaklight if style=='timber' else grout)
    for y,width,m in [(-3.28,.18,iron),(-3.74,1.02,teal),(-3.38,.051,gold),(-4.14,.052,gold),(-4.39,.18,iron),(-4.54,.062,brass)]:
        block('Route border',(0,y,.006),(31,width,.012),m)
    for i in range(-24,25):
        x=i*.53
        block('Marquetry',(x,-3.774,.024),(.28,.28,.025),jade if i%2 else gold,0,(0,0,pi/4))
    for i in range(-8,9):
        for y in (-.25,-2.68):
            block('Inlaid diamond',(1.43*i,y,.009),(.111,.111,.012),brass,0,(0,0,pi/4))

def edging():
    frame('footlights')
    # Fir, elm, ivy and a fallen course frame wide aspect ratios beyond the gate.
    for s in sides:
        for k in range(5):
            x=s*(10.6+k*.96)
            fir((x,3.54+sin(k),.03),5.81+cos(k*.93))
            coppice((x+.41*s,2.12,.01),1.82+sin(k)*.43)
            masonry(x,1.05,.87,.96,1.04,.9,2,True)
            for y in [1.52,.479]:
                garden((x,y,.91 if y>1 else .035),1.44)
            garden((x,-.03,.05),1.24)
        for i in range(7):
            garden((s*ran(8.13,9.49),ran(.15,2.07),.04),.81)

    for s in sides:
        for x,y,k in [(10.56,-1.85,1.27),(9.63,-2.88,1),(11.48,-2.9,.75)]:
            x*=s
            for z,r,h,m in [(.13,.4,.26,iron),(.24,.45,.062,gold),(.54,.29,.58,teal),(.81,.355,.084,gold)]:
                barrel('Lantern plinth',(x,y,z*k),r*k,h*k,m,n=10)
            lamp((x,y,1.21*k),k)
        for i in range(10):
            garden((s*ran(8.78,12.18),ran(-4.27,-3),.01),ran(.69,1.47))

def segmented_arch(x,y,z,w,h,d,t,metal,second):
    """Spandrel set in individual voussoirs, inner and outer ribs."""
    for i in range(34):
        a,b=(i+.029)*pi/34,(i+.971)*pi/34
        coords=[]
        for yy in (-.5,.5):
            for u,r in [(a,0),(a,1),(b,1),(b,0)]:
                coords.append((x+(w+r*t)*cos(u),y+yy*d,z+(h+r*t)*sin(u)))
        mesh('Arch brick',coords,[(0,1,2,3),(7,6,5,4),(1,5,6,2),(4,0,3,7),(0,4,5,1),(2,6,7,3)],
             second if i%5==2 else metal,bevel=.018)
        p=(x+(w+t*.5)*cos((a+b)/2),y-d*.53,z+(h+t*.5)*sin((a+b)/2))
        ball('Keystone rivet',p,.056,gold,6)
    for off in (0,t):
        arc('Arch rib',(x,y-d*.51,z),w+off,.039,gold,end=pi,u=X,v=Z,n=48,h=h+off)

def baluster(p,k=1):
    p=V(p)
    for z,r,h,m in [(.09,.28,.18,iron),(.18,.243,.05,gold),(.52,.174,.69,teal),(.86,.224,.12,brass),(.96,.282,.113,gold)]:
        barrel('Baluster',p+Z*z*k,r*k,h*k,m,n=8)
    ball('Finial',p+Z*1.08*k,.124*k,brass,8)

def terrace(width,d=5.86):
    block('Mossy apron',(0,d/2+.79,-.125),(width,d,.237),moss)
    for i in range(58):
        x=ran(-width/2,width/2)
        y=ran(.9,d)
        ball('Low rock',(x,y,0),(ran(.16,.4),ran(.11,.37),ran(.05,.19)),pick([rock,field,grass]),6)

def eyes(p,space,rad):
    for side in sides:
        q=V(p)+X*space*side
        ball('Porcelain',q,(rad,rad*.7,rad*1.08),paper,12,tilt)
        ball('Glass',q+F*.63*rad,(rad*.655,rad*.42,rad*.76),ink,12,tilt)
        ball('Gleam',q+F*rad-X*rad*.19+U*rad*.29,rad*.18,white,8)

def gary():
    """A carved smiling gate sign until the independent T174 cast arrives."""
    key='spec007:MODEL-gary-the-gateway'
    p=dais(key)
    frame('tortoise_sign',p,replaceWith=key)
    ball('Bronze saddle',(-.37,.05,1.095),(1.29,.733,1.071),oaklight,18)
    ball('Moss saddle',(-.37,-.026,1.1),(1.21,.76,1.001),moss,16)
    for x,z,r in [(-1.2,1,.33),(-.63,1.1,.36),(-.09,1,.31),(-.9,1.54,.343),(-.29,1.62,.316)]:
        barrel('Shield',(x,-.71,z),r,.12,brass,F,n=6)
        barrel('Shell lozenge',(x,-.79,z+.036),r*.85,.076,grass,F,n=6)
    for side in sides:
        ball('Gilded boot',(-.15+side*.82,-.14,.347),(.38,.49,.47),leaf,13)
        barrel('Gaiter',(-.15+side*.82,-.14,.29),.453,.21,teal,n=14)
        barrel('Rim',(-.15+side*.82,-.14,.4),.462,.081,gold,n=14)
    ball('Neck',(.689,-.58,1.17),(.39,.38,.811),grass)
    q=V((.802,-.67,1.98))
    ball('Carved head',q,(.735,.566,.691),leaf,18)
    ball('Muzzle',q+F*.466-U*.24,(.61,.332,.293),cream,14,tilt)
    eyes(q+F*.527+U*.133,.301,.231)
    for side in sides:
        at=q+F*.71+U*.136+X*side*.301
        arc('Monocle',at,.264,.026,brass,u=X,v=U,n=20)
        ball('Nostril',q+F*.79-U*.19+X*side*.135,.042,ink,7)
    arc('Smile',q+F*.758-U*.293,.279,.022,oak,pi+0.1,tau-.1,X,U,14,.097)
    barrel('Cap',(q.x,q.y,q.z+.564),.54,.18,teal,n=16)
    barrel('Braid',(q.x,q.y,q.z+.596),.56,.072,gold,n=16)
    barrel('Cap',(q.x,q.y,q.z+.732),.732,.221,teal,n=16,end=.591)
    rosette((q.x,q.y-.62,q.z+.781),.16,wax)

def paper_route():
    frame('postmark',(-.882,.874,1.865),cue='sent',value='true',effect='raise',by=.88)
    nqs((0,-.116,.06),1.21)
    for side in sides:
        block('Paper edge',(side*.796,-.053,.06),(.228,.091,.739),paper,.019,tilt)
        for v in range(4):
            block('Air mail stripe',(side*.799,-.105,.364-v*.174),(.13,.06,.081),
                  wax if v%2 else teal,.006,(asin(S),-.29,0))
    frame('arrival_wrap',(-.882,.883,1.92),cue='opened',value='true',effect='retire')
    block('Arrival sleeve',(0,.044,.029),(2.08,.179,1.318),orange,.041,tilt)
    for s in sides:
        line('Crease',front((0,0,0),s*.997,.646,.097),front((0,0,0),0,0,.091),.045,gold)
    barrel('Red seal',front((0,0,0),0,-.482,.137),.172,.081,wax,F,n=18)
    frame('outgoing_wrap',(-.882,.883,2.8),cue='sent',value='true',effect='reveal')
    block('New sleeve',(0,.044,.029),(2.08,.179,1.318),jade,.041,tilt)
    for s in sides:
        line('Crease',front((0,0,0),s*.997,.646,.097),front((0,0,0),0,0,.091),.045,glint)
    barrel('New wax',front((0,0,0),0,-.482,.137),.172,.081,fire,F,n=18)
    frame('chair',mount('spec007:PROP-seals-beach-chair'),replaceWith='spec007:PROP-seals-beach-chair',
          cue='chair',value='true',effect='reveal')
    for side in sides:
        for a,b in [((side*.48,.42,.04),(side*.48,-.31,.71)),((side*.48,-.34,.044),(side*.48,.6,1.72))]:
            line('Folding brace',a,b,.043,oaklight)
    for i in range(-3,4):
        block('Canvas',(.133*i,.31,1.107),(.132,.046,1.28),paper if i%2 else wax,0,(-.492,0,0))

def postern():
    marks((-.12,-1.636),{
        'gary': (-4.13,-1.033,287,511,-4.1,3.47,1.95,3.02,2.84),
        'letter':(-1.69,-1.16,532,511,-.882,.88,2.36,2.16,2.52),
        'seal':(3.66,-1.342,788,511,3.53,2.05,1.42,2.41,2.36),
        'proxy':(7.21,-1,1043,511,7.69,2.54,1.44,2.47,2.22),
    },mounts)
    discovery('padding-comb', (6.25,.397,1.01),1.56,.79)
    discovery('header-loupe', (.64,1.67,2.027),.71,.786)
    dawn(1.35,0)
    frame('ridge_village')
    block('Hillside',(0,9.61,-1.62),(31,6,3.17),grass)
    for i in range(24):
        x=-12+i
        ball('Roadside green',(x,10,-.268+sin(x*.78)*.23),(1.78,1.55,.565),pick([grass,spruce,field,broom]),8)
    for i in range(16):
        x=ran(-9,10)
        if abs(x-.12)>3:
            fir((x,9.49,-.23),ran(1,2.84))
    for i in range(10):
        x=-2.18+i*.532
        y=10.39-(i%3)*.53
        cottage((x,y,.123+sin(x*.78)*.19),ran(.29,.49),pick([orange,clay,slate]))
    x,y=.087,10.6
    block('Campanile',(x,y,.914),(.464,.5,1.83),stone,.034)
    block('Arched window',(x,y-.27,1.52),(.155,.05,.305),teal)
    barrel('Belfry',(x,y,2.13),.46,.856,teal,n=6,end=.033)
    ball('Gold cross',(x,y,2.645),.085,glint,7)
    frame('ridge_road')
    terrace(26)
    # Step down from the distant turn to the player's feet.
    road=[(-5,.56,.028,3.81),(-3.61,2.6,.04,3.38),(-1.44,4.21,.065,2.86),(1.2,6,.093,2.38),
          (1.52,7.02,.148,1.68),(.74,7.81,.214,1.17),(-.33,8.43,.281,.82),(-.45,9.07,.34,.52),(.07,9.65,.367,.27)]
    ribbon('Causeway',road,stone)
    for s in sides:
        sweep('Road verge',[(x+s*w*.5,y,z) for x,y,z,w in road],.042,cream)
    for x,y,w in [(-7.65,6.86,6.52),(-4.65,6.24,2.36),(5.13,6.58,4.12),(8.1,6.13,3.2)]:
        masonry(x,y,.916,w,.793,1.13,3,True)
    for x,y in [(-8.48,7),(-6.19,7.86),(-4.05,7.31),(4.87,7.31),(6.9,7.65),(8.75,7.9)]:
        fir((x,y,.23),ran(1.64,3.62))
    for x,y in [(-3.62,6.2),(3.19,6.56),(7.73,6.51)]:
        baluster((x,y,.9),1.25)
        lamp((x,y,2.62),.74)
    ribbon('River',[(5,.5,.06,6.95),(5.43,2.88,.14,6.15),(5.22,5.54,.088,3.84),(4.52,6.48,.08,2.9)],sea)
    for i in range(54):
        block('Ripples',(ran(2.39,7.13),ran(1,5.29),.145),(ran(.05,.52),.038,.021),pick([foam,lightblue]))
    frame('postern_gate')
    for s in sides:
        x=s*9.86
        for i in range(11):
            masonry(x,1.79,.621*(i+1),1.39,1.93,.618,1)
        for j in (-1,1):
            a=x+j*.45
            barrel('Fluted gate pier',(a,.667,3.18),.256,6.4,teal,n=10)
            for i in [0,.86,1.08,3.41,5.18,5.49,6.07]:
                barrel('Pier binding',(a,.667,i+.086),.304,.112,gold,n=12)
            for i in range(-1,2):
                barrel('Reed',(a+i*.12,.425,2.68),.026,4.39,brass,n=6)
        for i in [1.58,2.77,4.21]:
            rosette((x,.427,i),.314,jade)
        line('Lantern arm',(x,.37,5.5),(x-s*1.19,.37,5.5),.055,brass)
        arc('Brace',(x,.37,4.43),1.07,.056,brass,0,pi/2,X*(-s),Z,15)
        line('Chain',(x-s*1.15,.37,5.47),(x-s*1.15,.37,4.96),.026,iron)
        lamp((x-s*1.15,.37,4.47),1.22)
    segmented_arch(0,1.71,4.43,9.14,3.072,1.137,.785,teal,brass)
    for q in range(43):
        a=pi*(q+.5)/43
        x=9.421*cos(a)
        z=4.43+3.465*sin(a)
        block('Brass tracery',(x,1.063,z),(.23,.104,.23),gold,.016,(0,.785,0))
    frame('gate_treads')
    # Decorative blind arch, hook and lane bell over the upper left road.
    for s in sides:
        for x in [8.42,9.11]:
            p=V((s*x,3.75,2.83))
            for j in range(6):
                ball('Ivy leaf',p+X*(sin(j*3)*.126)+Z*j*.25,(.18,.14,.263),pick([pine,leaf,grass]),6)
    arc('Hook',(-2.55,6.8,3.51),.32,.049,iron,0,pi,X,Z,14)
    line('Wrought chain',(-2.87,6.8,2.96),(-2.87,6.8,3.51),.033,brass)
    for x,y,z in [(-3.56,8.17,0),(-2.74,6.97,.04),(4.18,6.69,1.08),(5.77,7.21,.07)]:
        garden((x,y,z),1.32)
    frame('arrival_comb',mount('spec007:PROP-padding-comb'),replaceWith='spec007:PROP-padding-comb')
    block('Bone rail',(0,0,.244),(1.56,.41,.41),teal,.04)
    for i in range(16):
        block('Bone tooth',((i-7.5)*.089,-.13,.462),(.062,.11,.452),paper,.013)
    block('Keeper',(0,-.22,.231),(1.57,.051,.115),gold,.014)
    frame('wheel',mount('spec007:PROP-ttl-snuffer-wheel'),replaceWith='spec007:PROP-ttl-snuffer-wheel')
    p=V((0,-.06,.551))
    barrel('Wheel',p,.56,.186,iron,F,n=22)
    arc('Brass bezel',p+F*.092,.535,.05,gold,u=X,v=U)
    for i in range(16):
        angle=tau*i/16
        a=cos(angle)*X+sin(angle)*U
        line('Cam',p+a*.17+F*.12,p+a*.48+F*.12,.029,brass if i%2 else glint,5)
    rosette(p+F*.14,.197,wax)
    frame('standards')
    for x,y in [(-7.46,5.36),(7.76,2.55)]:
        line('Escutcheon',(x, y+.68,.03),(x,y+.68,2.511),.074,teal)
    frame('atlas_signet',mount('spec007:MODEL-atlas-the-antlered-moose'),replaceWith='spec007:MODEL-atlas-the-antlered-moose')
    # The brass relief on the map case is superseded by Atlas himself.
    barrel('Atlas case',(0,.039,.22),.71,.451,oak,n=14)
    board((0,.08,1.224),2.09,1.756,jade)
    for s in sides:
        block('Map leaf',(s*.413,-.136,1.259),(.841,.084,1.208),paper,.018,(-asin(S),0,.21*s))
        arc('Binding',(.827*s,-.26,1.173),.086,.016,brass,u=X,v=Y,n=10)
        line('Antler staff',(0,.184,2.162),(s*1.146,.18,2.649),.119,brass,7,.051)
        for k in range(4):
            x=s*(.29+.269*k)
            line('Tine',(x,.19,2.162+abs(x)*.427),(x+s*.14,.196,2.628+abs(x)*.329),.093,gold,7,.024)
        barrel('Roller',(.847*s,-.17,1.252),.103,1.39,gold,U,9)
    rosette((0,-.185,2.093),.341,ruby)
    sweep('Dotted route',[(-.73,-.424,1.079),(-.55,-.368,1.187),(-.21,-.325,1.28),(-.36,-.193,1.5),(-.06,-.14,1.583)],.028,clay)
    frame('loupe',mount('spec007:PROP-header-loupe'),replaceWith='spec007:PROP-header-loupe')
    for x in sides:
        for z in sides:
            block('Lens',(.188*x,0,.647+z*.192),(.364,.136,.372),gold,.034)
            block('Glass',(.188*x,-.069,.647+z*.192),(.264,.061,.272),jade,.034)
    barrel('Handle',(0,0,.135),.068,.305,iron)
    frame('threshold')

    for k in ['spec007:MODEL-atlas-the-antlered-moose','spec007:PROP-proxy-puppet-stage',
              'spec007:PROP-archive-diptych','spec002:ASSET-CH02','spec007:PROP-cache-wax-warmer']:
        dais(k)
    for x,y,z,w,d in [(6.25,.51,.56,1.82,1.17),(-5.45,.89,.33,1.74,.95),(-8.77,2.17,.16,.84,.72),
                      (5.57,6.14,1.12,1.54,.92),(1.57,4.39,1.05,1.22,1.18)]:
        masonry(x,y,z,w,d,z,max(1,round(z/.37)),True)
    for x in [-8.91,-6.44,-5.87,-2.69,1.67,6.44,8.77]:
        garden((x,3.67 if x<0 else 4.19,.02),1.56)
    for x in [-2.735,1.23]:
        baluster((x,2.16,0),1.39)
        lamp((x,2.16,1.867),.79)
    line('Copper courier wire',(-3,5.26,2.88),(2.06,5.26,2.88),.027,brass)
    for x in [-3,2.06]:
        barrel('Wire standard',(x,5.26,1.47),.057,2.94,teal)
        ball('End cap',(x,5.26,3),.097,gold,8)
    frame('proxy_theatre',mount('spec007:PROP-proxy-puppet-stage'),replaceWith='spec007:PROP-proxy-puppet-stage')
    board((0,.37,1.127),2.43,2.109,oak)
    segmented_arch(0,.1,.995,.85,.757,.27,.277,stone,brass)
    for s in sides:
        block('Proscenium',(s*.99,.1,.527),(.312,.4,1.05),stone,.038)
        block('Proxy stage',(s*.444,-.064,.574),(.638,.205,.621),jade if s>0 else ruby,.026)
        barrel('Puppet head',(s*.444,-.113,1.04),.225,.228,paper,F,n=12)
    rosette((0,-.1,2.106),.3,wax)
    frame('archive_windows',mount('spec007:PROP-archive-diptych'),replaceWith='spec007:PROP-archive-diptych')
    board((0,.039,.72),1.82,1.26)
    for side in sides:
        block('Blank page',(side*.38,-.122,.71),(.621,.04,.85),paper if side>0 else ink,.008,tilt)
    frame('keeper')
    gary()
    ledger('postern-saddle-counter')
    paper_route()
    promenade('stone')
    # Changing width gives the diagonal road a turn at the threshold.
    frame('road_inlay')
    path=[(-7.47,-3.32,.017,3.562),(-6.178,-2.132,.018,3.817),(-5.225,-1.19,.018,3.811),(-5.086,.689,.017,3.818)]
    ribbon('Old road',path,stone)
    for s in sides:
        sweep('Roadside scroll',[(x+s*w*.491,y,z+.014) for x,y,z,w in path],.022,brass)
    for i in range(22):
        x=-5.19-ran(-1.35,1.66)
        y=ran(-2.9,.64)
        if y<-1.15: x+=y+1.14
        block('Paving scar',(x,y,.023),(ran(.15,.44),.044,.008),pick([cream,oaklight]))
    frame('raised_shoulder')
    for i in range(6):
        for side in sides:
            garden((side*(8.329+.211*i),4.726,1.058),1.023)
    edging()

def fence(p,length,height=.74):
    p=V(p)
    for z in [.28,.65]:
        block('Oak rail',p+Z*height*z,(length,.096,.124*height),oaklight,.017)
    n=max(3,round(length/.57))
    for i in range(n+1):
        a=p+X*(length*(i/n-.5))
        block('Survey peg',a+Z*height*.5,(.143,.162,height),oak,.016)
        barrel('Point',a+Z*height*1.045,.11,.164*height,stone,n=4,end=.014)
        block('Fence band',a+Z*height*.84,(.161,.183,height*.097),gold,.012)
        for z in [.28,.65]:
            ball('Nail',a+Z*z*height-Y*.093,.034,brass,6)

def maskwell():
    key='spec007:MODEL-maskwell'
    p=dais(key)
    frame('surveyor_signet',p,replaceWith=key)
    # The tape emerges under the lifted side of a curved armadillo shell.
    for i in range(8):
        x=-1.17+i*.216
        rad=sqrt(1-((x+.56)*.92)**2)
        ball('Shell ring',(x,.129,1.25),(.347,.82*rad,1.171*rad),stone if i%2 else oaklight,13)
        arc('Brass shell binding',(x,.11,1.24),.835*rad,.031,brass,.03,pi,Y,Z,17,1.181*rad)
    for i in sides:
        q=V((i*.737,-.37,.421))
        ball('Boot',q,(.414,.44,.347),oaklight,12)
        for j in range(3):
            line('Chalk claw',q-Y*.32+X*(j-1)*.13,q-Y*.636+X*(j-1)*.17-Z*.105,.077,paper,7,.023)
    p=V((.547,-.352,1.612))
    for i in sides:
        ball('Ear',p+X*i*.426+Z*.69,(.21,.17,.463),oaklight,12,(0,i*.28,0))
        ball('Inner ear',p+X*i*.426+Z*.71-Y*.081,(.139,.143,.39),orange,10,(0,i*.28,0))
    ball('Carved muzzle',p,(.721,.65,.742),stone,15)
    eyes(p+F*.584+U*.112,.296,.229)
    q=p+F*.677-U*.234
    ball('Snout',q,(.497,.42,.275),cream,12,tilt)
    ball('Nose',q+F*.407,(.216,.185,.141),ebony,10)
    for i in range(18):
        p=V((-1.497+i*.17,-.87,.234+sin(i*.6)*.09))
        block('Survey tape',p,(.175,.07,.28),paper,.005,tilt)
        block('Graduation',p+F*.042+U*.064,(.037,.018,.15 if not i%3 else .086),oak,.004,tilt)

def windmill(p,k):
    p=V(p)
    barrel('Mill base',p+Z*.76*k,.66*k,1.52*k,cream,n=10,end=.438*k)
    for z,r in [(.18,.67),(.81,.583),(1.46,.526)]:
        barrel('Hoop',p+Z*z*k,r*k,.088*k,teal,n=10)
    barrel('Mill roof',p+Z*1.827*k,.681*k,.782*k,clay,n=10,end=.042)
    hub=p+Z*1.342*k-Y*.76*k
    line('Axle',hub+Y*k,hub,.118*k,oak)
    for j in range(4):
        a=.638+j*pi/2
        axis=V((cos(a),0,sin(a)))
        span=axis.cross(Y)
        line('Sail boom',hub,hub+axis*k*1.51,.045*k,oaklight,6)
        for i in range(4):
            c=hub+axis*k*(.575+i*.241)
            block('Mill sail',c+span*k*.148,(.209*k,.046*k,.296*k),paper,.012,(0,-a,0))
        line('Sail edge',hub+axis*k*.47+span*.297*k,hub+axis*k*1.425+span*.297*k,.019*k,oak,5)
    rosette(hub-Y*.071*k,.183*k)

def valley():
    marks((-.963,-1.591),{
        'maskwell':(-6.369,-1.218,158,511,-6.82,2.56,1.73,3,2.655),
        'fences':(-3.541,-1.136,372,511,-3.19,2.43,.971,3.14,1.44),
        'quilt':(.122,-1.183,589,511,1.05,1.16,.784,3.01,1.35),
        'cottage':(3.761,-1.076,806,511,4.72,3.64,2.09,2.67,2.94),
        'bridge':(7.47,-1.052,1025,511,7.62,2.10,.845,2.65,1.29),
    },mounts)
    discovery('two-bank-footbridge',(8.63,1.346,.622),.784,.773)
    dawn(-4.91,1)
    frame('upper_pastures')
    terrace(29,10.95)
    block('Orchard terrace',(0,8.63,.119),(28,5.91,.327),field)
    for i in range(12):
        x=(i-5.5)*2.14
        ball('Rolling hill',(x,9,.18),(2.58,2.41,.62+.292*sin(x)),pick([grass,grass,field,broom]),9)
    # The road divides the mill stream from four separate stone terraces.
    ribbon('Road',[(3.63,.382,.012,2.19),(3.49,2.3,.044,2.14),(3.01,4.38,.11,1.84),
                   (2.91,6.78,.943,1.133),(1.78,7.6,1.197,.81),(.54,8.39,1.371,.564),(1.82,10.51,1.43,.273)],stone)
    for i in range(28):
        x=ran(-11,11)
        if abs(x-1.28)>1.15:
            fir((x,ran(9.08,10.89),.71),ran(.54,1.94))
    for n,(x,y,z,w,d,h,roof) in enumerate([(-5.59,6.585,1.57,3.63,3.51,1.78,clay),
            (-2.53,6.166,1.14,2.72,3.37,1.32,slate),(.18,5.428,.92,2.46,3.19,1.1,teal),
            (2.521,5.288,.75,1.873,3.009,.95,orange)]):
        masonry(x,y,z-.055,w,d,h,4)
        block('Family green',(x,y,z-.05),(w+.081,d+.041,.1),grass,.031)
        for j in range(3):
            cottage((x-w*.321+w*.314*j,y+.73+.14*(j%2),z),min(.54,w*.127),roof)
        for j in range(3):
            q=V((x+(j-1)*w*.32,y-d*.5-.054,z-.289))
            barrel('Census stamp',q,.11,.069,teal,Y,n=9)
            for u in range(n+1):
                a=(u-n*.5)*.049
                line('Mark',q+V((a,-.047,-.046)),q+V((a,-.047,.046)),.011,gold,4)
        for i in range(8):
            a=x+(i-3.5)*w*.115
            block('Rows planted',(a,y-.124,z+.021),(.115,.57,.046),broom if n<2 else leaf)
    for x,y,z,k in [(-9.57,6,0,2.53),(-8.37,7,0,1.57),(-6.98,6.44,1.57,1.18),
                    (9.29,5.24,.27,2.84),(8.23,7.03,.48,2.44),(3.86,6.65,.19,1.67)]:
        coppice((x,y,z),k)
    windmill((-7.822,7.398,.467),1.467)
    windmill((6.639,8.011,.476),1.091)
    frame('rolling_wheat')
    for x,y,w,d,k in [(-6.76,2.56,3.91,3.11,.024),(-3.19,2.43,3.06,1.8,.205),(1.03,1.25,3.18,1.86,.184),
                         (4.68,3.45,2.69,2.69,.327)]:
        masonry(x,y,k,w+.17,d+.059,k+.2,1,True)
        block('Cultivated plot',(x,y,k+.026),(w,d,.066),broom if x<0 else grass,.021)
    for i in range(17):
        p=V((-4.94+i*.199,3.52,.33))
        for j in range(3):
            q=p+V((ran(-.033,.043),ran(-.119,.18),ran(.21,.81)))
            line('Wheat',p,q,.024,broom,5)
            ball('Ear',q,(.044,.044,.143),gold if i%2 else cream,6)
    for x in [-9.344,-8.36,-5.12,-1.38,3.46,5.71,8.83]:
        garden((x,1.38,.14),1.38)
    frame('orchard')
    cottage((4.72,3.64,.383),1.057,clay,False,True)
    for i in range(13):
        ball('Apples',(ran(3.99,5.51),2.347,ran(.37,.561)),.122,pick([ruby,orange,leaf]),8)
    for x in [3.58,5.846]:
        p=V((x,3.49,.37))
        coppice(p,1.38)
        for i in range(8):
            ball('Apple',p+V((ran(-.44,.44),-.424,ran(.839,1.55))),.084,pick([wax,orange]),7)
    # The tin rooster and its later window light are separate from the optional fact.
    frame('weathercock',mount('spec007:PROP-cottage-weathercock'),replaceWith='spec007:PROP-cottage-weathercock')
    barrel('Spire',(0,0,.233),.054,.51,gold)
    ball('Rooster',(.014,0,.564),(.389,.17,.261),brass,12)
    ball('Head',(.248,0,.781),.197,gold,10)
    line('Beak',(.397,0,.789),(.657,0,.752),.087,glint,6,.01)
    for i in range(3):
        ball('Comb',(.179+i*.062,0,.969),.06,wax,7)
        line('Feather',(-.19,0,.52),(-.648,0,.524+i*.185),.045,jade,7,.117)
    frame('cottage_answer',cue='phase',value='bridge',effect='reveal')
    for x,z in [(.373,.641),(0,1.374)]:
        block('Answered window',(4.72+x*1.057,2.835,.383+z*1.057),(.302,.046,.298),fire)
    frame('harvest',cue='phase',value='settled',effect='reveal')
    for x,z in [(.373,.641),(0,1.374)]:
        block('Settled window',(4.72+x*1.057,2.835,.383+z*1.057),(.302,.046,.298),fire)
    for n in range(20):
        x=(n-9.5)*.613
        z=3.72+.803*(x/6)**2
        line('Bunting',(x,5.412,z),(x,5.412,z-.411),.211,[gold,jade,wax,paper][n%4],4,.017)
        line('Cord',(x-.313,5.412,z-.014*x),(x+.313,5.412,z+.014*x),.036,oak)
    frame('millstream')
    river=[(7.732,.73,.126,3.1),(7.264,2.81,.155,2.24),(6.784,4.11,.251,1.39),
           (5.762,6.32,.574,1.48),(5.552,7.37,.755,.814),(4.468,8.738,.857,.55)]
    ribbon('Dancing water',river,sea)
    for s in sides:
        sweep('Mill race',[(x+s*w*.5,y,z) for x,y,z,w in river],.068,foam)
    for j in range(31):
        a=ran(1,4.36)
        block('Sunfleck',(7.71-(a-1)*.28+ran(-.551,.69),a,.166+(a-1)*.039),(ran(.06,.49),.043,.025),lightblue)
    for x in [6.496,8.711]:
        masonry(x,2.1,.228,.61,1.731,.314,1,True)
    frame('footbridge',mount('spec007:PROP-two-bank-footbridge'),replaceWith='spec007:PROP-two-bank-footbridge')
    for i in range(-5,6):
        q=V((i*.24,0,.17+.16*cos(i*.285)))
        block('Foot plank',q,(.231,1.384,.173),pick(planks),.026)
    for s in sides:
        sweep('Rope',[(i*.24,s*.649,.93+.17*cos(i*.285)) for i in range(-5,6)],.053,stone)
        for i in (-5,-2,2,5):
            barrel('Rope post',(i*.24,s*.649,.611+.157*cos(i*.285)),.066,.793,oak,n=8)
    frame('west_heel', (8.63,1.346,.622))
    rosette((0,0,0),.247,teal,6)
    frame('folded_fence',mount('spec007:PROP-surveyors-folding-fence'),replaceWith='spec007:PROP-surveyors-folding-fence')
    fence((0,-.15,.019),3.121,1.082)
    frame('settlement_beam',(-3.19,1.804,1.081),cue='phase',value='fences',effect='turn',by=-.222)
    block('Settling rail',(0,0,0),(3.046,.087,.124),gold,.024)
    frame('map_quilt',mount('spec007:PROP-fallow-field-quilt'),replaceWith='spec007:PROP-fallow-field-quilt')
    for x in range(6):
        for j in range(4):
            q=V(((x-2.5)*.481,(j-1.5)*.441,.293+.051*j))
            block('Patch',q,(.484,.442,.192),[jade,clay,cream,teal][(x+j)%4],.031)
            block('Cross stitch',q+Z*.113,(.193,.193,.029),gold,.012,(0,0,pi/4))
    for side in sides:
        line('Quilt braid',(-1.49,side*.892,.384),(1.49,side*.892,.384),.063,brass,7)
    frame('survey_sill')
    for k in ['census-seed-sorter','slashs-scythe','boundary-plumb-bob','lonely-gatepost']:
        x,y,z,w,d,h,_=mounts['spec007:PROP-'+k]
        masonry(x,y,z,w,d,z+.06,1,True)
    maskwell()
    promenade('timber')
    edging()


def pennant(p,w,h,m):
    p=V(p)
    for scale,d,finish in [(1,0,gold),(.923,.041,m)]:
        q=p-Y*d
        mesh('Gonfalon',[q+(X*x*w+Z*z*h)*scale for x,z in [(-.5,.5),(.5,.5),(.5,-.24),(0,-.5),(-.5,-.24)]],
             [(0,1,2,3,4)],finish)
    line('Pole',p+Z*h*.48-X*w*.63,p+Z*h*.48+X*w*.63,.042,brass)
    for side in sides:
        ball('Stud',p+Z*h*.48+X*w*.645*side,.078,gold,7)
    rosette(p-Y*.119+Z*h*.117,w*.342,m,6)

def royal_face(slug,colour,cloak):
    """Heraldic reliefs remain on a landing until the dedicated rigs arrive."""
    key='spec007:MODEL-'+slug
    frame(slug+'_crest',mount(key),replaceWith=key)
    scale=1.13 if slug=='harriet' else 1
    p=V((0,-.19,1.553*scale))
    ball('Mantle',(0,.127,.791),(1.183,.81,.942),cloak,16)
    for s in sides:
        barrel('Forefoot',(s*.719,-.45,.391),.32,.782,colour,n=12)
        barrel('Cuff',(s*.719,-.45,.533),.352,.13,gold,n=12)
        for k in range(3):
            ball('Toe',(s*.719+(k-1)*.156,-.718,.12),(.086,.083,.102),cream,7)
        ball('Ear',p+X*s*.788+Z*.565,(.234,.173,.28),colour,10)
        ball('Ear inset',p+X*s*.788+Z*.581-Y*.084,(.171,.126,.177),clay,10)
    ball('Head',p,(.965,.672,.754),colour,18)
    eyes(p+U*.164+F*.592,.43,.245)
    q=p+F*.71-U*.304
    ball('Muzzle',q,(.918 if slug=='harriet' else 1.101,.447,.456),colour,16,tilt)
    for s in sides:
        ball('Nostril',q+F*.413+X*s*.331+U*.124,(.088,.046,.061),grout,8,tilt)
        line('Tusk',q+F*.233+X*s*.682-U*.188,q+F*.352+X*s*.644-U*.512,.089,paper,7,.042)
    arc('Solemn smile',q+F*.448-U*.103,.613,.024,ebony,pi+.17,tau-.17,X,U,17,.071)
    rosette((0,-.841,.519),.202,cloak,6)

def crown(p):
    p=V(p)
    barrel('Circlet',p,.457,.144,gold,n=16,end=.5)
    for i in range(8):
        a=tau*i/8
        v=X*cos(a)+Y*sin(a)
        line('Point',p+.41*v+Z*.093,p+.593*v+Z*.407,.181,gold,5,.027)
        ball('Jewel',p+.553*v+Z*.38,.073,ruby if i%2 else glint,7)
    barrel('Velvet',p+.085*Z,.397,.136,ruby,n=14)

def gatehouse():
    marks((1.187,-1.629),{
        'henry':(-3.912,-1.21,374,511,-3.15,4.97,2.18,2.96,2.48),
        'harriet':(3.18,-1.15,821,511,3.15,4.97,2.24,2.94,2.58),
        'cart':(-.62,-1.228,600,511,0,.97,.751,2.53,1.46),
        'seal':(6.629,-1.19,1035,511,6.84,1.58,1.33,2.18,2.19),
        'victor':(-7.33,-.984,286,57,-7.32,5.32,3.46,1.91,1.66),
        'llamas':(7.235,-.86,1068,181,7.23,5.31,3.54,2.146,1.7),
        'vector':(-7.94,-1.427,112,342,-7.62,3.48,1.563,2.24,1.54),
        'dot':(-5.35,-1.063,163,511,-5.93,1.07,1.23,1.39,1.83),
        'rudy':(8.28,-1.379,1133,356,8.65,3.77,1.32,1.48,1.43),
    },mounts)
    dawn(-.92,2)
    frame('kings_road')
    terrace(28,11.67)
    for i in range(21):
        x=ran(-8,8)
        if abs(x)<2.39: continue
        fir((x,ran(7.99,10.52),0),ran(1.217,3.658))
    ribbon('Road',[(0,5.211,.021,5.31),(-.57,7.51,.063,2.539),
        (.622,8.926,.108,1.437),(.27,9.896,.144,.831),(-.24,11.591,.25,.394)],stone)
    for i in range(3):
        cottage((-1.913+i*1.808,10.39,.023),.354,teal)
    frame('battlements')
    for s in sides:
        # A crenellated gatehouse with an open double gallery either side.
        x=8.114*s
        masonry(x,6.77,4.278,5.479,1.91,4.337,9,True)
        for i in range(7):
            a=x+(i-3)*.835
            masonry(a,6.681,4.858,.553,1.641,.544,1,True)
        for j in range(4):
            a=x+(j-1.5)*1.218
            block('Arrow loop',(a,5.79,3.591),(.189,.067,.69),teal,.025)
        x=s*5.16
        masonry(x,6.013,4.38,1.271,1.987,4.434,8,True)
        for j in sides:
            a=x+j*.414
            barrel('Tower rib',(a,4.906,2.087),.175,4.174,teal,n=9)
            for z in [.26,.52,2.73,3.42,3.74,4.08]:
                barrel('Binding',(a,4.906,z),.204,.121,gold,n=9)
        for a in [s*9.587,s*10.747,s*11.92]:
            masonry(a,3.96,4.49,1.137,1.731,4.62,8,True)
            barrel('Lookout',(a,3.92,5.093),1.047,1.34,slate,n=8,end=.126)
            pennant((a,2.986,3.19),.811,1.849,ruby if s<0 else jade)
            lamp((a,2.84,1.781),.969)
        pennant((s*5.16,4.641,3.189),.971,1.638,ruby if s<0 else jade)
        for i in range(6):
            p=V((s*(5.647+i*.72),5.638,4.123))
            for j in range(rng.randint(1,4)):
                ball('Tower ivy',p-Z*j*.129,(.14,.17,.184),pick([spruce,moss,grass]),7)
    segmented_arch(0,5.884,1.45,4.649,2.978,1.531,.482,stone,brass)
    arc('Inner vault',(0,5.089,1.449),4.54,.105,iron,0,pi,X,Z,48,2.864)
    # Each separate landing and step is an integral part of the gate.
    frame('royal_steps')
    for s in sides:
        for i in range(4):
            masonry(s*3.14,4.931-i*.392,.79-i*.188,3.309,2.457,.26,1,True)
        for i in range(8):
            x=s*3.14+(i-3.5)*.371
            block('Throne runner',(x,4.911,.817),(.368,2.25,.036),gold if i in [0,7] else ruby if s<0 else jade)
        # Rear bench at Victor's feet and the double llama wicket.
        masonry(s*7.31,5.267,1.98 if s<0 else 2.68,3.226,1.63,2.211 if s<0 else 2.8,5,True)
        for x in [5.918,8.725]:
            lamp((s*x,5.243,2.531 if s<0 else 3.226),.794)
        for x in [1.179,4.752]:
            baluster((s*x,3.89,.338),1.511)
            lamp((s*x,3.89,2.32),.921)
    masonry(0,4.306,.79,2.414,1.818,1.09,3,True)
    for k in ['preemption-pennon','last-hello-clepsydra','host-mapping-book','source-learning-turnstile',
              'gratuitous-bellows','iguana-battlement','flamingo-tag-spindle','rhino-port-shield','island-ferry-puzzle']:
        x,y,z,w,d,h,_=mounts['spec007:PROP-'+k]
        masonry(x,y,z,w+.081,d+.1,z+.064,max(1,round(z/.331)),True)
    dais('spec002:ASSET-CH02')
    royal_face('henry',col('Ochre glaze','c58058'),ruby)
    royal_face('harriet',col('Slate glaze','78859b'),jade)
    frame('coronation',(-3.15,4.012,3.626),cue='active',value='Harriet',effect='across',by=6.3)
    crown((0,0,0))
    frame('throne',mount('spec007:PROP-twin-landing-throne'),replaceWith='spec007:PROP-twin-landing-throne')
    board((0,.506,1.233),1.639,1.881,ruby)
    rosette((0,.194,1.593),.424,teal,8)
    block('Cushion',(0,0,.498),(1.941,1.355,.534),ruby,.158)
    for s in sides:
        for b in sides:
            barrel('Pawls',(s*.892,b*.449,.469),.112,.976,brass,n=8)
            ball('Pawl lock',(s*.892,b*.449,.99),.142,gold,10)
    frame('victor_roost',mount('spec007:PROP-victors-roost'),replaceWith='spec007:PROP-victors-roost')
    masonry(0,0,.52,2.092,1.067,.55,2,True)
    frame('vulture',mount('spec007:MODEL-victor-the-vrrp-vulture'),replaceWith='spec007:MODEL-victor-the-vrrp-vulture')
    ball('Ruff',(0,0,.759),(.599,.473,.691),ebony,13)
    for s in sides:
        ball('Wing',(s*.43,0,.65),(.285,.346,.646),slate,12,(0,-s*.39,0))
        ball('Foot',(s*.258,-.22,.1),(.197,.253,.086),gold,8)
    ball('Neck',(0,-.125,1.18),(.346,.358,.662),cream,13)
    ball('White crest',(.117,-.24,1.556),(.485,.429,.391),paper,13)
    eyes((.118,-.579,1.723),.223,.154)
    line('Hooked beak',(.119,-.596,1.592),(.316,-1.027,1.324),.244,orange,10,.091)
    frame('wicket',mount('spec007:PROP-llama-wicket'),replaceWith='spec007:PROP-llama-wicket')
    board((0,.124,.393),2.291,.681,jade)
    for s in sides:
        for x in sides:
            ball('Llama ear',(s*.584+x*.222,0,1.608),(.114,.105,.203),stone,10,(0,x*.22,0))
        barrel('Neck',(s*.584,0,.891),.272,.739,paper,n=9)
        ball('Llama',(s*.584,0,1.283),(.428,.281,.387),cream,11)
        eyes((s*.584,-.252,1.431),.163,.101)
        ball('Muzzle',(s*.584,-.266,1.21),(.226,.142,.145),oaklight,9)
        rosette((s*.584,-.183,.412),.218,wax if s<0 else teal)
    frame('side_garrison')
    for k in ['iguana-battlement','flamingo-tag-spindle','rhino-port-shield']:
        key='spec007:PROP-'+k
        frame('heraldic_'+k.replace('-','_'),mount(key),replaceWith=key)
        w,d,h=mounts[key][3:6]
        colour=jade if k.startswith('iguana') else wax if k.startswith('flamingo') else teal
        board((0,.025,h*.51),w*.83,h*.818,colour)
        if k.startswith('iguana'):
            for i in range(7):
                barrel('Crest',(-.861+i*.283,-.203,.945),.158,.553-.252*abs(i-3)/3,grass,n=4,end=.01)
            block('Drawbridge',(-.05,-.254,.428),(1.71,.296,.23),brass,.024)
        elif k.startswith('flamingo'):
            barrel('Spindle',(0,-.324,.981),.069,1.436,paper)
            for i in range(4):
                barrel('Tag',(0,-.324,.54+i*.26),.29,.153,[gold,jade,stone,orange][i],n=9)
        else:
            rosette((0,-.127,.81),.466,iron)
            line('Port horn',(0,-.34,.81),(.081,-.7,1.318),.167,cream,9,.013)
    frame('hosts',mount('spec007:PROP-host-mapping-book'),replaceWith='spec007:PROP-host-mapping-book')
    for s in sides:
        p=V((s*.387,0,.503))
        block('Open slate',p,(.739,.156,.897),paper,.018,tilt)
        for i in range(5):
            line('Writing',front(p,-.24,.217-i*.102,.081),front(p,.211,.217-i*.102,.081),.017,iron)
    frame('fdb',(-.75,2.197,1.69),cue='active',value='Harriet',effect='across',by=1.5)
    rosette((0,0,0),.204,teal)
    top=ledger('exchange-loan-cart')
    frame('cart_ledger',top,replaceWith='spec007:PROP-exchange-loan-cart')
    for s in sides:
        p=V((s*.432,-.282,.328))
        block('Switch book',p,(.817,.113,.636),paper,.037,tilt)
        for i in range(3):
            line('Binding',front(p,-.28,.171-i*.157,.06),front(p,.28,.171-i*.157,.06),.024,jade if s>0 else ruby)
        rosette((s*.876,-.702,-.944),.269,iron)
    promenade('stone')
    frame('palace_runner')
    block('Carpet',(0,-1.337,.014),(3.15,3.743,.012),ruby)
    for s in sides:
        block('Carpet stitching',(s*1.427,-1.337,.026),(.083,3.743,.012),gold)
        for j in range(12):
            block('Lozenge',(s*1.217,.379-.329*j,.027),(.143,.14,.013),cream,0,(0,0,pi/4))
    edging()


def workmen():
    key='spec007:MODEL-barry-the-backhoe-beaver'
    p=dais(key)
    frame('beaver',p,replaceWith=key)
    ball('Tail',(-.81,.111,.597),(.51,.376,.942),grout,14,(0,-.662,0))
    for i in range(4):
        line('Tail mark',(-1.367,-.202,.933+i*.109),(-.718,-.202,.449+i*.115),.02,oaklight,5)
    for s in sides:
        ball('Boot',(s*.431,-.31,.131),(.287,.336,.189),iron,11)
    ball('Digger body',(0,0,.749),(.776,.598,.698),oaklight,13)
    for s in sides:
        line('Harness',(s*.427,-.448,1.221),(s*.401,-.503,.334),.125,orange,8)
        block('Reflector',(s*.422,-.564,.707),(.223,.051,.156),white,.014)
        ball('Ear',(s*.706,-.092,2.124),(.251,.161,.24),oaklight,11)
    p=V((0,-.21,1.762))
    ball('Muddy beaver',p,(.879,.693,.717),oaklight,18)
    eyes(p+F*.649+U*.1,.367,.244)
    q=p+F*.728-U*.305
    for s in sides:
        ball('Cheek',q+X*s*.202,(.303,.252,.219),stone,12)
        block('Incisor',q+X*s*.077-U*.261+F*.067,(.123,.176,.268),paper,.019,tilt)
    ball('Nose',q+F*.209+U*.114,(.217,.146,.098),ebony,10)
    barrel('Helmet brim',(0,-.21,2.299),.922,.097,gold,n=19)
    ball('Hard hat',(0,-.19,2.288),(.776,.672,.41),orange,14)
    block('Ridge',(0,-.23,2.56),(.246,.829,.338),gold,.071)
    rosette((0,-.905,2.431),.163,iron,6)
    key='spec007:MODEL-deputy-dai-the-bloodhound'
    frame('kennel')
    p=dais(key)
    frame('hound',p,replaceWith=key)
    ball('Watch coat',(0,0,.641),(.891,.654,.69),teal,13)
    p=V((0,-.224,1.39))
    ball('Hound',p,(.746,.574,.697),cream,14)
    ball('Liver spot',p+F*.398-X*.303+U*.143,(.346,.227,.367),oaklight,14)
    for s in sides:
        ball('Drooping ear',p+X*.772*s-U*.218,(.291,.271,.684),oak,13,(0,-s*.197,0))
    eyes(p+F*.558+U*.124,.309,.191)
    for s in sides:
        ball('Muzzle',p+F*.64-U*.215+X*s*.176,(.267,.222,.265),paper,12)
    block('Diamond nose',p+F*.837-U*.154,(.232,.143,.232),ink,.048,(-asin(S),pi/4,0))
    rosette((0,-.679,.439),.241,teal,6)
    key='spec007:MODEL-hector-the-helpful-heron'
    frame('bucket_post')
    p=dais(key)
    frame('heron',p,replaceWith=key)
    for points in [[(.143,0,.02),(.047,0,.62),(.33,.04,1.31)],[(-.38,.02,.58),(-.25,.02,.931),(-.123,.04,1.32)]]:
        sweep('Long leg',points,.053,orange,7)
    ball('Rust wing',(.211,0,1.21),(.619,.395,.409),clay,14,(0,-.28,0))
    sweep('S neck',[(0,0,1.24),(-.239,-.101,1.517),(-.048,-.116,1.777),
                    (.288,-.116,1.97),(.398,-.139,2.164),(.219,-.181,2.464),(.05,-.211,2.531)],
          [.217,.216,.196,.16,.138,.141,.186],cream,10)
    ball('Heron',(-.014,-.17,2.541),(.411,.326,.361),paper,12)
    eyes((-.141,-.432,2.593),.161,.131)
    line('Spear',(-.218,-.354,2.454),(-1.143,-.59,2.36),.134,orange,8,.019)

def bridge():
    marks((.278,-1.696),{
        'barry':(-6.033,-1.189,173,511,-5.82,3.26,1.85,3.023,2.84),
        'seal':(-2.857,-1.098,395,511,-2.91,1.8,1.51,2.31,2.34),
        'bench':(-.82,-1.131,600,511,.06,1.154,.888,3.1,1.797),
        'deputy':(4.091,-1.272,812,511,4.24,1.97,1.428,2.482,2.18),
        'file':(7.21,-.879,1034,511,7.59,3.41,1.898,2.341,2.78),
    },mounts)
    discovery('lease-request-pad',(7.24,.638,.85),1.386,.876)
    discovery('cottage-lease-clock',(8.39,5.649,2.945),1.075,1.073)
    dawn(2.72,3)
    frame('gorge')
    block('Gorge river',(0,5.477,-1.88),(33,15.002,3.479),sea)
    for i in range(58):
        x=ran(-3.478,4.294)
        y=ran(.498,11.14)
        block('Current',(x,y,-.131),(ran(.09,.69),.045,.024),pick([jade,lightblue,foam]))
    for s in sides:
        # A cut bank on either edge of the diagonal excavation.
        for j in range(7):
            y=1.379+j*1.441
            x=s*(7.872+j*.131)+(y-5.9)*.28
            top=.174+j*.186
            block('Trench bank',(x,y,top-.853),(10.021,1.651,1.679),grout,.043)
            block('Bank green',(x,y,top),(10,1.619,.14),grass if j%3 else field,.021)
            for k in range(3):
                xx=x-s*4.998+ran(-.111,.212)
                block('Bank stone',(xx,y,top-.33-.431*k),(.573,1.439,.41),pick(stones),.061)
            if j>=3:
                for i in range(4):
                    fir((x+ran(-3.23,3.46),y+.012,top),ran(.91,2.64))
    frame('timber_works')
    # Scaffolding steps toward the eye, with the central gap above the river.
    for s in sides:
        for i in range(5):
            x=s*(2.164+i*1.481)
            y=6.203+i*.282
            z=2.221+i*.042
            for j in sides:
                p=V((x,y+j*.543,0))
                line('Pier',p-Z*.18,p+Z*(z+.751),.136,oak,8,.102)
                for h in [.411,z-.251,z+.389]:
                    barrel('Clasp',p+Z*h,.164,.146,brass,n=8)
                if i:
                    line('Cross brace',p+Z*.281,p+V((-1.48*s,-.282,z-.11)),.071,oaklight,6)
                    line('Cross brace',p+Z*(z-.11),p+V((-1.48*s,-.282,.281)),.071,oaklight,6)
                    line('Control rope',p+Z*(z+.659),p+V((-1.48*s,-.282,z+.618)),.036,gold,6)
            for k in range(5):
                block('Span plank',(x+s*(k-2)*.303,y+(k-2)*.056,z),(.298,1.559,.165),pick(planks),.018,(0,0,s*.182))
            if i in [1,3]:
                lamp((x,y-.546,z+.921),.627)
        for i in range(4):
            x=s*(1.721+i*.238)
            block('Torn plank',(x,5.983,1.985-i*.125),(.678,.19,.122),oaklight,.014,(0,-s*.978,0))
        line('Frayed rope',(s*2.164,5.6,2.911),(s*1.461,5.318,1.698),.041,brass)
        # Timber cranes with real booms, suspension pins and wrapped winches.
        x=s*6.895
        y=5.38
        barrel('Crane spindle',(x,y,2.026),.148,4.056,teal,n=9)
        for z in [.84,1.33,3.42,3.912]:
            barrel('Shaft collar',(x,y,z),.212,.117,gold,n=9)
        end=V((s*4.71,5.374,4.144))
        for off in [-.123,.123]:
            line('Boom',(x+s*.72,y+off,3.49),end+Y*off,.084,oaklight,6)
        line('Strut',(x,y,2.319),end,.093,brass,7)
        barrel('Hoist',end,.269,.492,teal,Y,n=14)
        rosette(end-Y*.239,.199)
        line('Suspension',end,end-Z*1.517,.025,ink,6)
        arc('Cargo hook',end-Z*1.702,.183,.049,gold,pi*.5,pi*1.97,X,Z,16)
    frame('repair_scaffolds')
    for slug in ['breakaway-span','fiber-splice-cradle','receiver-lantern-mast','tag-sieve',
                 'bridge-root-gauge','herons-relay-bucket','lease-request-pad','binding-hounds-trough',
                 'four-beat-hoist','neighbour-weather-arch']:
        x,y,z,w,d,h,_=mounts['spec007:PROP-'+slug]
        masonry(x,y,z,w,d,z+.18,1 if z<.42 else 3,True)
    dais('spec002:ASSET-CH02')
    for s in sides:
        for j in range(7):
            x=ran(7.78,9.33)*s
            garden((x,1.672,.383),1.142)
        for j in range(12):
            x=ran(1.95,2.488)*s
            ball('Rubble',(x,ran(1.06,4.47),.03),(ran(.143,.274),.214,.227),pick(stones),7)
    frame('cut_ridge')
    for i in range(13):
        x=-5.93+i
        y=10.232+sin(i)*.29
        ball('Far bank',(x,y,.17),(1.539,1.118,.439),pick([field,grass,moss]),8)
        fir((x,y,.411),ran(.668,1.72))
    for i in range(31):
        x=ran(-1.8,1.8)
        y=ran(6.21,9.387)
        block('Current glint',(x,y,-.103),(ran(.135,.415),.039,.021),pick([foam,lightblue]))
    frame('west_cable',cue='fiber',value='true',effect='retire')
    for s in sides:
        sweep('Severed fibre',[(s*3.319,5.47,1.99),(s*2.02,5.38,1.812),(s*1.496,5.029,1.241),
              (s*1.361,4.967,.425)],.069,ink)
        for k in range(5):
            line('Broken thread',(s*1.361,4.967,.439),(s*(1.471-.094*k),4.898,.171),.018,orange if k%2 else foam,5)
    frame('new_cable',cue='fiber',value='true',effect='reveal')
    sweep('Fiber run',[(3.33*sin(t),5.41,1.967-.43*cos(t)) for t in [pi*(i/16-.5) for i in range(17)]],.092,iron)
    frame('light',cue='carrier',value='true',effect='reveal')
    for s in sides:
        lamp((s*2.164,5.662,3.274),.912)
    frame('service_bays',mount('spec007:PROP-breakaway-span'),replaceWith='spec007:PROP-breakaway-span')
    centre=V((0,.008,1.297))
    board(centre,2.921,1.684,teal)
    for k in range(3):
        p=front(centre,0,(k-1)*.474,.17)
        block('Channel',p,(2.74,.106,.382),iron,.047,tilt)
        for i in range(k+1):
            line('Bore mark',front(p,(i-k*.5)*.159,-.123,.078),front(p,(i-k*.5)*.159,.123,.078),.038,paper,5)
    for i,field_name in enumerate(['carrier','tagged','lease']):
        pos=front((.01,4.138,1.487),0,(i-1)*.474,.254)
        frame('sockets_'+field_name,pos)
        for s in sides:
            barrel('Empty socket',X*s*1.167,.172,.096,brass,F,n=12)
            barrel('Test bezel',X*s*1.167+F*.049,.129,.041,ink,F,n=12)
        frame('reading_'+field_name,pos,cue=field_name,value='true',effect='reveal')
        for s in sides:
            barrel('Test glass',X*s*1.167+F*.09,.116,.047,fire,F,n=12)
    frame('cut_ends',mount('spec007:PROP-fiber-splice-cradle'),replaceWith='spec007:PROP-fiber-splice-cradle')
    for s in sides:
        barrel('Wire',(s*.612,-.029,.391),.127,.752,iron,X,n=12)
        barrel('Collar',(s*.264,-.029,.391),.173,.146,brass,X,n=12)
    frame('splice',(-6.22,.991,.771),cue='fiber',value='true',effect='reveal',replaceWith='spec007:PROP-fiber-splice-cradle')
    barrel('New splice',(0,0,0),.116,.38,lightblue,X,n=10)
    frame('boot_marks',mount('spec007:PROP-binding-hounds-trough'),replaceWith='spec007:PROP-binding-hounds-trough')
    block('Examination pan',(0,0,.225),(2.298,.58,.349),oak,.03)
    for s in sides:
        for j in range(3):
            ball('Paw mark',(s*.716+(j-1)*.121,-.309,.271),(.045,.031,.064),gold,7)
        ball('Heel',(s*.716,-.309,.151),(.12,.028,.056),cream,8)
    frame('fibre_lamp',mount('spec007:PROP-receiver-lantern-mast'),replaceWith='spec007:PROP-receiver-lantern-mast')
    baluster((0,0,0),1.937)
    barrel('Closed shutter',(0,0,2.192),.301,.484,iron,n=10)
    frame('fibre_signal',(-8.21,1.553,2.314),cue='carrier',value='true',effect='reveal')
    rosette((0,0,0),.238,fire)
    frame('tags',mount('spec007:PROP-tag-sieve'),replaceWith='spec007:PROP-tag-sieve')
    board((0,.069,.519),1.325,.89,brass)
    for i in range(5):
        block('Tooth',((i-2)*.223,-.079,.498),(.166,.139,.594),teal,.021)
    frame('tag',(-4.21,.429,.517),cue='trunk',value='true',effect='raise',by=.316,replaceWith='spec007:PROP-tag-sieve')
    block('Brass key',(0,0,0),(.169,.139,.286),glint,.021)
    frame('last_cottage')
    masonry(8.39,5.86,.913,2.171,1.794,1.25,3,True)
    cottage((8.39,5.86,.943),.801,slate,False,True)
    frame('clock',mount('spec007:PROP-cottage-lease-clock'),replaceWith='spec007:PROP-cottage-lease-clock')
    board((0,0,.548),1.182,1.092,ruby)
    barrel('Clock face',(0,-.164,.526),.427,.094,cream,Y,n=16)
    for i in range(12):
        a=i*tau/12
        ball('Hour nub',(.359*cos(a),-.249,.522+.359*sin(a)),.031,ink,6)
    frame('last_cottage_lantern',cue='lease',value='true',effect='reveal')
    lamp((9.071,5.234,2.078),.713)
    frame('clock_hand',(8.39,5.61,2.92),cue='lease',value='true',effect='turn',by=1.48,
          replaceWith='spec007:PROP-cottage-lease-clock')
    line('Hand',(0,0,0),(0,0,.32),.041,ruby)
    frame('office',mount('spec007:PROP-lease-request-pad'),replaceWith='spec007:PROP-lease-request-pad')
    board((0,0,.427),1.339,.83,teal)
    for i in range(5):
        ball('Pin',(-.427+i*.211,-.171,.511),.089,paper,8)
    frame('scoop',mount('spec007:PROP-herons-relay-bucket'),replaceWith='spec007:PROP-herons-relay-bucket',
          cue='helper',value='true',effect='raise',by=.754)
    barrel('Bucket',(0,0,.321),.3,.608,oaklight,n=12,end=.446)
    for z in [.081,.508]:
        barrel('Bucket loop',(0,0,z),.333+z*.26,.061,brass,n=12)
    arc('Handle',(0,0,.61),.41,.031,iron,0,pi,X,Z,15)
    frame('occupancy',cue='lease',value='true',effect='reveal')
    for x,z in [(.373,.641),(0,1.374)]:
        block('Cottage lamp',(8.39+x*.801,5.229,.943+z*.801),(.237,.037,.213),fire)
    frame('span_restored',cue='phase',value='proven',effect='reveal')
    for i in range(-4,5):
        block('Link plank',(i*.323,6.191,2.208),(.315,1.586,.146),pick(planks),.031)
    for s in sides:
        line('Span line',(-2.161,6.203+s*.54,2.862),(2.161,6.203+s*.54,2.862),.035,gold,7)
    workmen()
    top=ledger('three-world-loan-bench')
    frame('bench_drawers',top,replaceWith='spec007:PROP-three-world-loan-bench')
    for i in range(3):
        p=V(((i-1)*.862,-.756,-.57))
        board(p,.822,.731,[teal,clay,jade][i])
        for k in range(i+1):
            line('Drawer numeral',front(p,(k-i*.5)*.14,-.147,.184),front(p,(k-i*.5)*.14,.147,.184),.039,paper,5)
    promenade('timber')
    frame('chain')
    for s in sides:
        for k in range(8):
            block('Bank marker',(s*(6.611+k*.316),-.131,.017),(.164,.38,.017),gold if k%2 else ink,.003,(0,0,.316))
    edging()


if __name__=='__main__':
    if name=='W01':
        postern()
    elif name=='W02':
        valley()
    elif name=='W03':
        gatehouse()
    elif name=='W04':
        bridge()
    else:
        raise ValueError(name)
    save()
