# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Editable components for the city instrument makers.

One drawing unit = 1/60 m. Use V((east,north,height)) in the workshop
or p(east,up,toward_eye) for the engraved face of an instrument.
"""
from math import cos, sin, tau, radians
import bpy
from mathutils import Vector as V, Quaternion

X, Y, Z = V((1,0,0)), V((0,1,0)), V((0,0,1))
EL = radians(29)
F = V((0,-cos(EL),sin(EL)))
U = V((0,sin(EL),cos(EL)))
O = V()
SIDES = (-1,1)

def p(x=0, up=0, front=0):
    return x*X + up*U + front*F

def wall(x, row, north):
    return V((x-600,north,(430-row-north*sin(EL))/cos(EL)))

def deck(x, row, height=0):
    return V((x-600,(430-row-height*cos(EL))/sin(EL),height))

def rim(t, r, second=U):
    return r*(X*cos(t)+second*sin(t))

def linear(rgb):
    v = [int(rgb[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4 for c in v)

# Base colour, metallic, roughness, emitted intensity. Geometry and
# material nodes survive editing. The runtime uses a vertex-light bake.
finishes = {
    'iron': ('345363', .67,.46,0), 'coal': ('0f1b25',.6,.4,0),
    'steel': ('839fa3',.83,.32,0), 'brass': ('c28243',.74,.35,0),
    'gold': ('efb66e',.68,.26,.13), 'copper': ('ab552e',.75,.34,0),
    'patina': ('3c8376',.5,.42,0), 'teal': ('106064',.38,.29,0),
    'jade': ('419e8e',.29,.25,.07), 'ink': ('0d282b',.29,.46,0),
    'night': ('091824',.12,.71,0), 'ivory': ('fff0cb',.1,.35,.67),
    'vellum': ('f5d8a1',.0,.68,.11), 'seal': ('af2d1f',.28,.41,.13),
    'felt': ('7b2530',.1,.68,.0), 'silk': ('d84827',.13,.35,.12),
    'elm': ('703b21',.15,.66,0), 'oak': ('a46435',.2,.56,0),
    'glass': ('58c8c6',.21,.16,.35), 'amber': ('ffba4e',.18,.23,.81),
    'lamp': ('ffe0a2',.16,.16,1.23), 'shade': ('060e1c',0,.89,0),
}

def material(finish):
    name = 'Guild · '+finish
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    rgb,metal,rough,glow = finishes[finish]
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*linear(rgb),1)
    mat.metallic,mat.roughness,mat['glow'] = metal,rough,glow
    if not mat.use_nodes:
        mat.use_nodes = True
    sockets = mat.node_tree.nodes.get('Principled BSDF').inputs
    sockets['Base Color'].default_value = mat.diffuse_color
    sockets['Metallic'].default_value = metal
    sockets['Roughness'].default_value = rough
    if glow:
        sockets['Emission Color'].default_value = mat.diffuse_color
        sockets['Emission Strength'].default_value = glow
    return mat

def section(title, condition='', opened=True):
    global collection
    collection = bpy.data.collections.new(title)
    bpy.context.scene.collection.children.link(collection)
    collection['shutter'] = condition
    collection.hide_viewport = not opened

def mesh(name, at, vertices, faces, finish, bevel=0, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata([V(v)/60 for v in vertices],[],faces)
    data.materials.append(material(finish))
    if smooth:
        data.shade_smooth()
    obj = bpy.data.objects.new(name,data)
    collection.objects.link(obj)
    obj.location = at/60
    if bevel:
        mod = obj.modifiers.new('Worn bevel','BEVEL')
        mod.width,mod.segments,mod.harden_normals = bevel/60,2,True
    return obj

def box(name, at, size, finish, bevel=1, normal=Z, roll=0):
    w,d,h = V(size)/2
    vertices = [(x,y,z) for z in (-h,h) for x,y in ((-w,-d),(w,-d),(w,d),(-w,d))]
    faces = [(3,2,1,0),(4,5,6,7)] + [(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)]
    obj = mesh(name,at,vertices,faces,finish,min(bevel,min(size)*.42))
    obj.rotation_euler = (Quaternion(normal,roll) @ Z.rotation_difference(normal)).to_euler()
    return obj

def panel(name,at,size,finish,bevel=1,roll=0):
    return box(name,at,size,finish,bevel,F,roll)

def plate(name,at,outline,depth,finish,bevel=.5,second=U):
    """Closed extrusion of a counterclockwise outline in the face plane."""
    n = len(outline)
    normal = X.cross(second)
    verts = [X*x+second*y+normal*d for d in (-depth/2,depth/2) for x,y in outline]
    faces = [tuple(reversed(range(n))),tuple(range(n,n*2))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    return mesh(name,at,verts,faces,finish,bevel)

def beam(name,a,b,w,d,finish,bevel=.6):
    vp = b-a
    return box(name,(a+b)/2,(w,d,vp.length),finish,bevel,vp.normalized())

def turned(name,at,rings,finish,axis=Z,n=16,smooth=True):
    """Each pair is the radius and signed axial distance from the pivot."""
    rot = Z.rotation_difference(axis.normalized())
    v = [rot@V((r*cos(tau*i/n),r*sin(tau*i/n),z)) for r,z in rings for i in range(n)]
    end = len(v)-n
    fs = [(j+i,j+(i+1)%n,j+(i+1)%n+n,j+i+n) for j in range(0,end,n) for i in range(n)]
    fs.extend((tuple(reversed(range(n))),tuple(range(end,end+n))))
    result = mesh(name,at,v,fs,finish,smooth=smooth)
    for cap in result.data.polygons[-2:]:
        cap.use_smooth = False
    return result

def disc(name,at,r,depth,finish,axis=F,n=20,b=.8):
    h = depth/2
    b = min(h*.72,r*.47,b)
    rings = [(r-b,-h),(r,-h+b),(r,h-b),(r-b,h)] if b else [(r,-h),(r,h)]
    return turned(name,at,rings,finish,axis,n)

def rod(name,a,b,r,finish,n=8,end=None):
    delta = b-a
    if delta.length < .001:
        raise ValueError('Zero length '+name)
    return turned(name,a,[(r,0),(r if end is None else end,delta.length)],finish,delta,n)

def wire(name,points,r,finish,n=7):
    """A continuous joint, with shared rings at each change of tangent."""
    verts = []
    u = None
    for i,q in enumerate(points):
        t = (points[min(i+1,len(points)-1)]-points[max(i-1,0)]).normalized()
        u = t.orthogonal().normalized() if u is None else (u-t*t.dot(u)).normalized()
        v = t.cross(u)
        radius = r[i] if isinstance(r,list) else r
        verts += [q-points[0]+radius*(u*cos(tau*j/n)+v*sin(tau*j/n)) for j in range(n)]
    fs = [(j+i,j+(i+1)%n,j+(i+1)%n+n,j+i+n) for j in range(0,len(verts)-n,n) for i in range(n)]
    return mesh(name,points[0],verts,fs,finish,smooth=True)

def arc(name,at,r,thick,finish,start=0,stop=tau,second=U,steps=24):
    return wire(name,[at+rim(start+(stop-start)*i/steps,r,second) for i in range(steps+1)],thick,finish,6)

def stud(at,r=2,finish='gold',axis=F):
    return turned('Peened fastener',at,[(r,0),(.84*r,.59*r),(.41*r,r)],finish,axis,7)

def foot(at,w,d):
    """Tapered shadow on a floor or equipment shelf, exported with vertex alpha."""
    n = 24
    verts = [O]+[V((w*s*cos(i*tau/n),d*s*sin(i*tau/n),0)) for s in (.61,1) for i in range(n)]
    fs = [(0,i+1,(i+1)%n+1) for i in range(n)]
    fs += [(i+1,i+n+1,(i+1)%n+n+1,(i+1)%n+1) for i in range(n)]
    obj = mesh('Deck contact',at+Z*.35,verts,fs,'shade')
    obj['falloff'] = [w,d]

def trim(at,w,h,finish='ink'):
    panel('Backing iron',at,(w+5,h+5,6),'coal',1.9)
    panel('Drawn brass lip',at+F*3,(w+2,h+2,3),'gold',1.12)
    panel('Vitreous enamel',at+F*4.5,(w,h,2),finish,.8)
    for k in SIDES:
        stud(at+p(k*(w/2-4),0,5.4),1.8)
    return at+F*5.7

def wheel(at,r,teeth=10):
    """Open pinion with ribbed hub, curved spokes and separate drive teeth."""
    arc('Drive rim',at,r*.81,r*.099,'copper')
    arc('Burnished edge',at+F*r*.087,r*.8,r*.04,'gold')
    for i in range(teeth):
        t = tau*i/teeth
        panel('Gear tooth',at+rim(t,r*.937),(r*.29,r*.156,r*.19),'brass',r*.038,t)
        if i%2==0:
            wire('Swept spoke',[at+rim(t+.35,r*.17),at+rim(t+.18,r*.57),at+rim(t,r*.8)],r*.076,'brass')
    disc('Axle boss',at,r*.34,r*.46,'coal',n=12)
    disc('Bronze cap',at+F*r*.22,r*.26,r*.17,'gold',n=8)
    stud(at+F*r*.29,r*.138,'iron')

def bud(at,stem,w,finish='jade'):
    """A folded leaf with a slightly lifted edge, raised midrib and chased outline."""
    left = stem.cross(F).normalized()*w
    outline = [O,stem*.38-left,stem*.7-left*.74,stem,stem*.68+left*.75,stem*.29+left*.91]
    peak = stem*.47+F*(w*.61)
    fs = [(i,(i+1)%6,6) for i in range(6)]+[((i+1)%6,i,7) for i in range(6)]
    mesh('Chased leaf',at,outline+[peak,peak-F*w],fs,finish)
    wire('Midrib',[at,at+peak,at+stem],[w*.15,w*.12,.31],'gold')
    wire('Fine border',[at+v for v in outline[:4]],w*.078,'brass')

# Bench punches from the city's original workshops. Keep the cutters
# independent of fonts, platform text shaping and any external files.
glyphs = {
    '0': '100103143443413010', '1': '122024 1434',
    '2': '011030414223040444', '3': '0030413212 32433404',
    '4': '3034 300343', '5': '40000232433404',
    '6': '301001031434433202', '7': '004014',
    '8': '10011232433414031232413010', '9': '421201103041433414',
    'A': '0401204144 0242', 'B': '040030413212 32433404',
    'C': '4130100103143443', 'D': '04003041433404',
    'E': '40000444 0232', 'F': '400004 0232',
    'G': '41301001031434434222', 'H': '0004 4044 0242',
    'I': '0040 2024 0444', 'J': '0040 3033241403',
    'K': '0004 400244', 'L': '000444', 'M': '0400224044',
    'N': '04004440', 'O': '100103143443413010',
    'P': '040030413202', 'Q': '100103143443413010 2344',
    'R': '040030413202 2244', 'S': '4010011232433404',
    'T': '0040 2024', 'U': '000314344340', 'V': '0002244240',
    'W': '0004224440', 'X': '0044 4004', 'Y': '002240 2224',
    'Z': '00400444', '?': '011030412222 2324', '-': '0242',
    '+': '0242 2024', ' ': ''
}


def etch(p, text, height, mat="ivory", up=U, wide=.76, stroke=.139, tracking=.32):
    across = X
    normal = across.cross(up).normalized()
    half = height*stroke*.5
    vertices = []
    faces = []
    for i, char in enumerate(text):
        centre = p+across*height*(wide+tracking)*(i-(len(text)-1)/2)
        strokes = set()
        for path in glyphs[char].split():
            chain = [centre+height*(wide*across*(int(path[j])/4-.5)+up*(.5-int(path[j+1])/4))
                     for j in range(0,len(path),2)]
            for a, b in zip(chain,chain[1:]):
                edge = frozenset((tuple(a),tuple(b)))
                if a == b or edge in strokes:
                    continue
                strokes.add(edge)
                along = (b-a).normalized()*half
                side = along.cross(normal)
                start = len(vertices)
                vertices.extend(v-p+k*normal for k in (0, .66)
                                for v in (a-along-side, a-along+side, b+along+side, b+along-side))
                for quad in ((4, 5, 6, 7), (3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5),
                             (2, 3, 7, 6), (3, 0, 4, 7)):
                    faces.append(tuple(start+index for index in quad))
    mesh('Lettering · '+text, p, vertices, faces, mat)['legend'] = text
