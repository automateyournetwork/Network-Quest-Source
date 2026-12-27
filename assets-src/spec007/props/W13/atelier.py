# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Shared cloth, turning and lettering for the four Sovereign Realms benches.
Imported by the W13 to W16 recipes after the common prop workshop.
"""
from workshop import *

plum=col('Plum silk','6a3678')
violet=col('Lapis violet','4a3f9e',.08)
madder=col('Madder silk','c04348')
coral=col('Vermilion silk','f5664b',0,.06)
rose=col('Rose silk','e0668b')
orchid=col('Lilac silk','d49be6',0,.12)
saffron=col('Saffron silk','ffa336',0,.1)
bone=col('Raw silk','ffecc8',0,.12)
lacquer=col('Dark lacquer','47243c')
cherry=col('Cherry lacquer','a5303f',.12)
walnut=col('Oiled walnut','7e4030')
cedar=col('Pale cedar','c9764a')
peacock=col('Peacock enamel','14555f',.2)
celadon=col('Celadon glaze','74d9bf',.1,.2)
night=col('Night enamel','1b1c40')
silver=col('Silver leaf','c3dbe6',.4,.08)
lead=col('Dull lead','8a93a6',.25)
fern=col('Reed green','4f9a5c')
sprig=col('Young reed','a9cb58')
pearl=col('Pearl glaze','fff6e2',.05,.3)


def oval(name,x,y,z,rx,ry,h,m,n=22,end=1):
    """A disc centred at z with an elliptical plan."""
    o=barrel(name,(x,y,z),rx,h,m,n=n,end=rx*end)
    o.scale.y=ry/rx
    return o


def plinth(rx,ry,m=peacock,trim=gold,h=.1,n=24,cloth=plum):
    oval('Plinth',0,0,h/2,rx,ry,h,m,n)
    oval('Plinth rim',0,0,h+.012,rx*.96,ry*.96,.024,trim,n)
    oval('Plinth felt',0,0,h+.026,rx*.86,ry*.86,.012,cloth,n)


def turned(name,x,y,profile,m,n=16,k=1):
    """Lathe a profile of (height, radius) pairs, lowest first."""
    pts=[(x+r*cos(i*tau/n),y+k*r*sin(i*tau/n),z) for z,r in profile for i in range(n)]
    top=len(pts)-n
    faces=stage.panels(n,len(profile))+[tuple(reversed(range(n))),tuple(range(top,top+n))]
    return mesh(name,pts,faces,m,smooth=True)


def silk(name,fn,nu,nv,m,smooth=True):
    """Cloth from fn(u,v). Let u run rightward and v upward or away."""
    pts=[fn(i/nu,j/nv) for j in range(nv+1) for i in range(nu+1)]
    return mesh(name,pts,stage.panels(nu+1,nv+1,False),m,smooth=smooth)


def hem(name,fn,m=gold,t=.018,n=12,closed=False):
    return sweep(name,[fn(i/n) for i in range(n+(not closed))],t,m,5,closed)


def tack(x,y,z,r=.03,m=gold):
    ball('Tack',(x,y,z),r,m,6)


# Grid of three by five points. Each letter keeps its own silhouette: a D has a
# straight left side and square left corners, an O has all four corners cut.
alphabet={
 'A':['00 03 14 23 20','02 22'], 'B':['00 04 1.44 23.4 22.6 1.42 02','1.42 21.4 20.6 1.40 00'],
 'C':['23.3 1.54 0.54 03.3 00.7 0.50 1.50 20.7'], 'D':['00 04 1.24 23 21 1.20 00'],
 'E':['24 04 00 20','02 1.52'], 'H':['04 00','24 20','02 22'], 'I':['14 10'],
 'L':['04 00 20'], 'M':['00 04 12 24 20'], 'N':['00 04 20 24'],
 'O':['0.60 1.40 20.8 23.2 1.44 0.64 03.2 00.8 0.60'], 'P':['00 04 1.44 23.4 22.6 1.42 02'],
 'R':['00 04 1.44 23.4 22.6 1.42 02','12 20'], 'S':['23.3 1.54 0.54 03.4 02.6 0.52 1.52 21.4 20.6 1.50 0.50 00.7'],
 'T':['04 24','14 10'], 'U':['04 00.8 0.60 1.40 20.8 24'],
 'i':['12.4 10','13.5 13.7'], 'e':['01.3 21.3 21.9 1.52.6 0.52.6 01.9 00.7 0.50 1.50 20.5'],
 's':['22.2 1.52.6 0.52.6 02.1 0.51.5 1.51.2 20.6 1.50 0.50 00.4'],
 '?':['03.2 0.54 1.54 23.3 22.7 12 11.3','10 10.2'],
 '0':['0.60 1.40 20.8 23.2 1.44 0.64 03.2 00.8 0.60'], '1':['0.33.3 14 10','0.40 1.60'],
 '2':['03.2 0.54 1.54 23.3 22.6 00 20'], '3':['03.4 0.54 1.54 23.4 22.6 1.52.1 0.72.1','1.52.1 21.5 20.6 1.50 0.50 00.6'],
 '4':['1.60 1.64 01.3 21.3'], '5':['24 04 02.3 1.42.5 21.9 20.7 1.40 0.50 00.6'],
 '6':['1.84 0.64 03 00.7 0.50 1.50 20.7 21.8 1.52.4 0.52.4 01.8'], '7':['04 24 0.80'],
 '8':['12.1 0.42.1 02.6 03.4 0.54 1.54 23.4 22.6 1.62.1 12.1 0.42.1 01.6 00.6 0.50 1.50 20.6 21.6 1.62.1'],
}


def pair(code):
    """Read 'xz' where x is 0, 1, 2 or a decimal such as 1.4 and z likewise."""
    # x takes a decimal point only when followed by one digit and then z.
    if len(code)>=4 and code[1]=='.': return float(code[:3]),float(code[3:])
    return float(code[0]),float(code[1:])


def word(text,x,y,z,h,m,t=.062,gap=.74):
    """Raised letters on a vertical face, centred on x and z. No font file."""
    for i,c in enumerate(text):
        cx=x+(i-(len(text)-1)/2)*h*gap
        for path in alphabet.get(c,[]):
            pts=[(cx+(px-1)*h*.26,y,z+(pz-2)*h*.25) for px,pz in map(pair,path.split())]
            sweep('Letter '+c,pts,t*h*1.25,m,5)


def plaque(x,y,z,w,h,m,trim=gold,d=.06):
    """Framed vertical tablet. Its painted face is at y-d/2-.02."""
    block('Tablet rim',(x,y,z),(w+.07,d,h+.07),trim,.012)
    block('Tablet face',(x,y-d/2-.008,z),(w,.026,h),m,.006)
    return y-d/2-.034


def gem(name,x,y,z,w,h,m,d=.024):
    """Flat diamond facing the viewer."""
    return board(name,[(x-w,z),(x,z-h),(x+w,z),(x,z+h)],y,d,m)


def horn(name,a,b,r,m,mouth=ink,lip=gold):
    """A speaking horn from a to a flared mouth at b."""
    a,b=V(a),V(b)
    d=(b-a).normalized()
    sweep(name,[a,a.lerp(b,.45),a.lerp(b,.8),b],[r*.32,r*.42,r*.7,r],m,12)
    barrel('Horn lip',b,r*1.07,.035,lip,d,14)
    barrel('Horn throat',b+d*.02,r*.86,.02,mouth,d,14)


def sector(name,r0,r1,ky,a,b,z0,z1,m,n=5,bevel=0,c=(0,0)):
    """Part of a ring in plan, squeezed by ky toward the viewer."""
    pts=[(c[0]+r*cos(a+(b-a)*i/n),c[1]+ky*r*sin(a+(b-a)*i/n)) for i in range(n+1) for r in (r1,)]
    inner=[(c[0]+r0*cos(b-(b-a)*i/n),c[1]+ky*r0*sin(b-(b-a)*i/n)) for i in range(n+1)]
    return board(name,pts+inner,(z0+z1)/2,z1-z0,m,bevel,'Z')
