# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Build one furnished station. Run with -- C01 through C08, C10, C11 or C12.

Uses the Canopy's modelling units, material recipes, deck profile and
apprentice wardrobe. One unit in this drawing is 1/60 m. Positive X runs
east, positive Y runs north, positive Z is up. Each bench is a working
three-dimensional assembly. Its engraved readouts sit on the glass.
"""
import sys
import json
import math
import random
from pathlib import Path
from math import sin, cos, pi, tau
import bpy
from mathutils import Vector, Quaternion

V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
tilt = math.radians(29)
S, C = sin(tilt), cos(tilt)
VIEW = -C * Y + S * Z
UP = S * Y + C * Z
code = sys.argv[sys.argv.index('--')+1]
rng = random.Random(200+int(code[-1]))
root = Path(__file__).resolve().parent
register = json.loads((root.parent/'asset-manifest.json').read_text())
assets = {a['assetId'].split('-')[-1]: a for a in register['assets']
          if a['roomId'] == 'spec002:' + code and a['kind'] in ('character-model', 'prop-model')}
if code not in ('C01','C02','C03','C04','C05','C06','C07','C08','C10','C11','C12'):
    raise ValueError('Use the approved Canopy master for C09.')
room = next(a for a in register['assets'] if a['batch'] in ('T107', 'T108', 'T109', 'T110') and a['roomId'] == 'spec002:' + code)
destination = root.parents[2]/room['source']
destination.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = code + ' · ' + room['title']
scene.render.resolution_x, scene.render.resolution_y = 1200, 540
scene.render.resolution_percentage = 100
scene.world = bpy.data.worlds.new('Mist off the viaduct')
scene.world.color = (.032, .121, .132)
scene['credit'] = 'John Capobianco, 2026 · Network Quest · CC BY 4.0'
scene['assetId'] = room['assetId']
scene['cameraPlate'] = [1200, 540]
scene['roomId'] = room['roomId']
scene['scope'] = 'Apprentice and Photon occupy the marked walks at runtime.'
scene.view_settings.view_transform = 'Standard'


def metres(p):
    return (V(p) - 600 * X) / 60


def ground(x, row, z=0):
    """A point on a horizontal plane, projected at x, row."""
    return V((x, (430 - row - z * C) / S, z))


def face(x, row, depth):
    """A point on a vertical wall, projected at x, row."""
    return V((x, depth, (430 - row - depth * S) / C))


def linear(rgb):
    def f(x):
        v = int(x, 16) / 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    return tuple(f(rgb[i:i+2]) for i in (0, 2, 4))


def finish(name, rgb, metal=.35, rough=.45, emission=0):
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*linear(rgb), 1)
    material.metallic = metal
    material.roughness = rough
    material['glow'] = emission
    if not material.use_nodes:
        material.use_nodes = True
    surface = material.node_tree.nodes.get('Principled BSDF')
    surface.inputs['Base Color'].default_value = material.diffuse_color
    surface.inputs['Metallic'].default_value = metal
    surface.inputs['Roughness'].default_value = rough
    if emission:
        surface.inputs['Emission Color'].default_value = material.diffuse_color
        surface.inputs['Emission Strength'].default_value = emission
    return material


ink = finish('Blackened rivet iron', '17252d', .75, .36)
iron = finish('Blue-grey cast iron', '38525a', .62)
zinc = finish('Hammered zinc', '72807b', .75)
brass = finish('Spun brass', 'ce8546', .74, .29)
bright = finish('Hand-burnished edges', 'efb66e', .56, .27)
rust = finish('Browned copper', '884229', .72, .34)
verdigris = finish('Copper patina', '367870', .6)
teal = finish('Teal enamel', '13575c', .47, .22)
black = finish('Lampblack and pitch', '0b171e', .1)
ivory = finish('Ivory indices', 'fff0cb', .12, .34, .25)
globe = finish('Milk glass', 'ffe3a2', .18, .18, 1.3)
flame = finish('Amber flame', 'ff8a2b', .18, .15, 1.25)
glass = finish('Signal glass', 'ffc454', .32, .1, 1.05)
water = finish('Turquoise vitreous enamel', '358f88', .3, .21)
leaf = finish('Polished holly', '215550', .32, .18)
elm = finish('Aged heartwood', '793821', .18, .54)
bark = finish('Root scales', 'a95827', .21, .51)
planks = [finish('Oiled oak ' + str(i), col, .09, .68)
          for i, col in enumerate(('875e45', '92684b', '7b5543', '83513b'))]
scarf = finish('Marigold silk', 'e44315', .11, .59, .28)
cloth = finish('Russet hem', 'b1210f', .08, .68, .25)
sky = [finish('Haze ' + str(i), col, 0, 1, 1)
       for i, col in enumerate(('40737f', '285963', '1a3b48', '113443', '0b202e'))]
window = finish('Distant windows', 'ffc570', .01, .67, .68)
haze = finish('Backlit mist', '528994', 0, 1, 1)


def section(name, parent=None):
    global collection
    collection = bpy.data.collections.new(name)
    (parent or scene.collection).children.link(collection)
    return collection


def obj(name, data, p):
    item = bpy.data.objects.new(name, data)
    collection.objects.link(item)
    item.location = metres(p)
    return item


def marker(name, p, kind='PLAIN_AXES', display_size=.17):
    target = obj(code + '_' + name, None, p)
    target.empty_display_type = kind
    target.empty_display_size = display_size
    target.show_name = True
    return target


def light(name, p, color, power, size=.55, kind='POINT'):
    data = bpy.data.lights.new(name, type=kind)
    data.color = linear(color)
    data.energy = power
    data.shadow_soft_size = size
    return obj(name, data, p)


def mesh(name, p, vertices, faces, mat, bevel=0, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata([V(v) / 60 for v in vertices], [], faces)
    data.materials.append(mat)
    if smooth:
        data.shade_smooth()
    item = obj(name, data, p)
    if bevel:
        edge = item.modifiers.new('Rolled edge', 'BEVEL')
        edge.width = bevel / 60
        edge.segments = 1
        edge.harden_normals = True
    return item


def block(name, p, size, mat=iron, bevel=0, angle=0):
    w, d, h = V(size) / 2
    pts = [(x, y, z) for z in (-h, h) for x, y in ((-w, -d), (w, -d), (w, d), (-w, d))]
    item = mesh(name, p, pts, [(3, 2, 1, 0), (4, 5, 6, 7),
                *((i, (i+1) % 4, (i+1) % 4 + 4, i+4) for i in range(4))], mat, bevel)
    item.rotation_euler.z = angle
    return item


def beam(name, a, b, w, d, mat=iron, bevel=0):
    v = b-a
    item = block(name, (a+b)/2, (w, d, v.length), mat, bevel)
    item.rotation_euler = v.to_track_quat('Z', 'Y').to_euler()
    return item


def lathe(name, p, profile, mat=brass, n=12, axis=Z, smooth=True):
    """Profile lists radius and axial offset of each successive ring."""
    q = Z.rotation_difference(axis.normalized())
    pts = [q @ V((r*cos(tau*i/n), r*sin(tau*i/n), z)) for r, z in profile for i in range(n)]
    end = len(pts) - n
    sides = [(k+i, k+(i+1) % n, k+(i+1) % n+n, k+i+n)
             for k in range(0, end, n) for i in range(n)]
    sides += [tuple(reversed(range(n))), tuple(range(end, end+n))]
    result = mesh(name, p, pts, sides, mat, smooth=smooth)
    for poly in result.data.polygons[-2:]:
        poly.use_smooth = False
    return result


def pipe(name, a, b, r, mat=iron, n=10, taper=None):
    return lathe(name, a, [(r, 0), (r if taper is None else taper, (b-a).length)], mat, n, b-a)


def barrel(name, p, radius, height, mat=iron, axis=Z, n=12, bevel=0):
    z = height/2
    profile = [(radius, -z), (radius, z)] if not bevel else [
        (radius-bevel, -z), (radius, -z+bevel), (radius, z-bevel), (radius-bevel, z)]
    return lathe(name, p, profile, mat, n, axis)


def stud(p, r=2, axis=-Y, mat=bright):
    return lathe('Peened rivet', p, [(r, 0), (.84*r, .64*r), (.44*r, r)], mat, 6, axis)


def sweep(name, points, r, mat, n=8):
    """Sweep a tapered section along a branch, retaining editable joint rings."""
    rings = []
    normal = None
    for i, point in enumerate(points):
        tangent = (points[min(i+1, len(points)-1)]-points[max(i-1, 0)]).normalized()
        normal = tangent.orthogonal().normalized() if normal is None else (
            normal - tangent.dot(normal)*tangent).normalized()
        bitangent = tangent.cross(normal)
        rad = r[i] if isinstance(r, list) else r
        rings += [point - points[0] + rad*(cos(tau*k/n)*normal + sin(tau*k/n)*bitangent) for k in range(n)]
    faces = [(k+i, k+(i+1) % n, k+(i+1) % n+n, k+i+n)
             for k in range(0, len(rings)-n, n) for i in range(n)]
    return mesh(name, points[0], rings, faces, mat, smooth=True)


def arch(p, r, mat, thickness=2, start=0, end=pi, n=16):
    sweep('Crown moulding', [p+r*(X*cos(a)+Z*sin(a))
           for a in (start+(end-start)*i/n for i in range(n+1))], thickness, mat, 6)


def dial(p, radius, mat=brass, depth=4, n=20):
    return barrel('Machined disc', p, radius, depth, mat, -Y, n, min(1.5, depth*.24))


def cage(p, r=11, glow=True):
    """An ovoid street lamp, protected by safety bars and a spun cap."""
    lathe('Fluted luminaire', p, [(r*.52, -1.3*r), (.89*r, -.9*r), (r, .1*r),
          (.83*r, .86*r), (.6*r, r)], globe, 10)
    lathe('Lamp hood', p, [(r*1.22, r*.79), (r*1.26, r*.99), (.6*r, 1.53*r),
          (.31*r, 1.55*r), (.24*r, 1.93*r)], rust, 12)
    for dz, rad, finish in [(-1.23, .83, rust), (.92, 1.29, bright), (-.42, 1.03, brass)]:
        barrel('Guard band', p+Z*dz*r, rad*r, r*.16, finish)
    for i in range(4):
        delta = r*(cos(tau*i/4+.63)*X+sin(tau*i/4+.63)*Y)
        pipe('Safety bar', p+delta*.8-1.25*r*Z, p+delta+Z*r, r*.1, brass, 5)
    if glow:
        light('Lantern', p, 'ff9b44', 23*(r/10)**2)
        marker('glow_' + str(len(bpy.data.lights)), p, 'SPHERE', r/60)


def board(p, length, pitch, angle):
    # The extra cuts along the top are lamp and contact samples for the bake.
    count = math.ceil(length/29)
    profile = [(-pitch/2, -4.2), (-pitch/2, -.85), (-pitch/2+.75, 0),
               (pitch/2-.75, 0), (pitch/2, -.85), (pitch/2, -4.2)]
    pts = [(length*(i/count-.5), y, z) for i in range(count+1) for y, z in profile]
    faces = [(6*i+k, 6*i+k+1, 6*i+k+7, 6*i+k+6) for i in range(count) for k in range(5)]
    faces += [tuple(range(6)), tuple(reversed(range(count*6, count*6+6)))]
    item = mesh('Cross oak', p, pts, [tuple(reversed(f)) for f in faces[:-2]] + faces[-2:], rng.choice(planks))
    item.rotation_euler.z = angle


def cog(p, r):
    dial(p, r*1.17, ink, 5)
    arch(p-5*Y, r*.82, brass, .16*r, 0, tau, 24)
    for i in range(12):
        a = i*tau/12
        v = X*cos(a)+Z*sin(a)
        beam('Tooth', p-5*Y+v*r*.88, p-5*Y+v*r*1.1, r*.21, 6, brass, 1)
        if i % 2 == 0:
            beam('Spoke', p-6*Y, p-6*Y+v*r*.78, r*.17, 5, brass, 1.3)
    dial(p-9*Y, .36*r, rust, 6, 10)
    dial(p-13*Y, .21*r, bright, 5, 8)



night = finish('Petrol blue vitreous enamel', '0d282b', .39, .32)
mint = finish('Sea-coloured signal', '62d7ce', .24, .17, .96)
red = finish('Vermilion wax', 'af331e', .15, .7)
carmine = finish('Fireproof lacquer', '7b271b', .46, .41)
paper = finish('Oxide-stained parchment', 'eec886', .01, .82, .14)
coal = finish('Blue-steel shadow', '101820', .28, .64)
graphite = finish('Graphite', '233032', .16, .68)
chalk = finish('Scribed ivory', 'fff0cb', .1, .6, 1.02)
fire = finish('Furnace mouth', 'ff6740', .1, .35, 1.5)
chain = finish('Burnt umber', '60351d', .41, .53)

# Stamps drawn for the estate foundry. Connect each pair of grid points
# with a stroke of a square cutter. No font or external file is needed.
glyphs = {
    '0': '100103143443413010', '1': '122024 1434',
    '2': '011030414223040444', '3': '003041321232433404',
    '4': '3034 300343', '5': '40000232433404',
    '6': '301001031434433202', '7': '004014',
    '8': '10011232433414031232413010', '9': '421201103041433414',
    'A': '0401204144 0242', 'B': '04003041321233443404',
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


def etch(p, text, height, mat=ivory, up=Z, wide=.76, stroke=.139, tracking=.32):
    across = X
    normal = across.cross(up).normalized()
    half = height*stroke*.5
    vertices = []
    faces = []
    for i, char in enumerate(text):
        centre = p+across*height*(wide+tracking)*(i-(len(text)-1)/2)
        for path in glyphs[char].split():
            chain = [centre+height*(wide*across*(int(path[j])/4-.5)+up*(.5-int(path[j+1])/4))
                     for j in range(0,len(path),2)]
            for a, b in zip(chain,chain[1:]):
                along = (b-a).normalized()*half
                side = along.cross(normal)
                start = len(vertices)
                vertices.extend(v-p+k*normal for k in (0, .66)
                                for v in (a-along-side, a-along+side, b+along+side, b+along-side))
                for quad in ((4, 5, 6, 7), (3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5),
                             (2, 3, 7, 6), (3, 0, 4, 7)):
                    faces.append(tuple(start+index for index in quad))
    mesh('Lettering · '+text, p, vertices, faces, mat)


def porthole(p, r, lens, finish=brass):
    dial(p, r, ink, r*.22, 36)
    dial(p-.14*r*Y, r*.93, finish, .11*r, 36)
    dial(p-.215*r*Y, r*.83, night, .09*r, 32)
    dial(p-.26*r*Y, r*.77, lens, .065*r, 36)
    arch(p-.22*r*Y, .89*r, bright, max(.65,.022*r), .16*pi,.88*pi, 14)
    for i in range(8):
        t = (i+.5)*tau/8
        stud(p+.87*r*(cos(t)*X+sin(t)*Z)-.198*r*Y, .039*r, mat=zinc)
    return p-.3*r*Y


def plaque(p, w, h, value='', paint=night):
    block('Riveted plaque', p, (w+7,10,h+8), coal, 3)
    block('Bronze lip', p-5*Y, (w+3,6,h+4), bright, 2)
    block('Enamel bed', p-8*Y, (w,3,h), paint, 1.3)
    for k in (-1,1):
        stud(p+X*k*(w/2-6)-10*Y,2.3)
    if value:
        etch(p-10*Y,value,min(h*.46,(w-26)/len(value)),chalk)


def survey():
    section('00 · Survey and registered plates')
    for role, focal, width in [('camera',face(600,270,0),20),('lens',*lens)]:
        eye = obj(code+'_'+role, bpy.data.cameras.new(code+' · '+role), focal+3900*VIEW)
        eye.data.type = 'ORTHO'
        eye.data.ortho_scale = width
        eye.data.clip_end = 150
        eye.rotation_euler.x = pi/2-tilt
        if role == 'camera':
            scene.camera = eye
        else:
            eye['aspect'] = 3.25
            marker('focus', focal, 'SPHERE', .17)
    light('Amber key', V((100,-420,680)), 'ffd596', 2600, 2.2, 'AREA')
    light('Sky rim', V((840,550,700)), 'aaffff', 3300, 2.8, 'AREA')
    for i,x in enumerate(keys):
        marker('tool_'+str(i), V((x,138,120)), 'SPHERE',.26)
    for i,(x,row,sign) in enumerate(walks):
        name = ['entry','0','1','2'][i]
        mark = ground(x,row)+(2.2*Z if x==walks[0][0] else Z*.12)
        # T111 registered the Hall without a raised seal. Preserve the
        # two positions on its lip and the camera-space actor marks.
        if code == 'C11':
            height = {'entry':2.2, '1':1.65}.get(name,0)
            mark = ground(x,row,height)
        anchor = marker('walk_'+name,mark,'CIRCLE',.34)
        anchor['heading'] = sign*.36
        lift = 27 if code == 'C03' and name == '1' else 4
        # On the inner span the assistant hovers above the deck rim and scarf.
        if code == 'C06' and name in ('0','1'):
            lift = 37
        # On right-facing marks the scarf streams toward Photon.
        if code in ('C07','C08','C10','C11','C12') and sign==1:
            lift = 27
        # Bank Photon clear of the Recursive's left bearing.
        offset = 61 if code == 'C11' and name=='1' else 12
        span = 44 if code=='C11' and name=='2' else 57
        marker('photon_'+name,mark-sign*span*X-offset*Y+lift*Z,'CIRCLE',.21)
    for station, at in cast.items():
        label = marker(station,at,'CIRCLE',.43)
        label['role'] = assets[station]['title']
    if code in ('C10','C11','C12'):
        # Keep exit markers in the same order as the two-way walk map.
        for target, x in stations.exits[code]:
            marker('exit_'+target,ground(x,491),'ARROWS',.24)
    marker('skyline',face(600,270,1500))


def fitting(number, at):
    subject = 'PR%03d' % number
    plaque = marker(subject,at,'CUBE',.16)
    plaque['subject'] = assets[subject]['assetId']
    plaque['title'] = assets[subject]['title']
    # Seats for the separately modelled T115 to T118 allocations.
    plaque['placement'] = 'Seat only. No prop credit in architecture.'


# Rectangular gallery over the gorge. The far layers can be replaced by the
# later painting without disturbing any of the local fixtures or work lights.
def gorge():
    section('10 · Under the spans')
    block('Coal fog', face(600,270,1840), (1500,5,1320), haze)
    for level, mat in enumerate(sky):
        d = 1660-175*level
        x = -82
        while x < 1300:
            w = rng.randint(20,75)
            high = rng.randint(36,144)+level*62
            p = face(x,high,d+rng.uniform(-15,15))
            block('Distant works',p-405*Z,(w,24,810),mat)
            if code == 'C02' or rng.randrange(4) == 0:
                for k in (-1,1):
                    a = p+k*.24*w*X
                    pipe('Cinder stack',a,a+Z*rng.uniform(29,86),w*.13,mat,7,w*.085)
            elif code == 'C03' or rng.randrange(2):
                lathe('Bell cupola',p,[(w*.49,0),(w*.46,12),(w*.33,22),(1,w*.82)],mat)
                pipe('Finial',p,p+Z*w*1.18,1.2,mat,5,.25)
            else:
                beam('Shallows',p-.25*w*X,p+.25*w*X,.12*w,20,mat)
            for k in range(7):
                top = p+X*rng.uniform(-w*.38,w*.38)-14*Y-Z*rng.uniform(8,120)
                block('Distant lamp',top,(rng.choice((1.1,3,4)),1,rng.uniform(4,9)),
                      window if rng.random()<.39 else sky[max(0,level-1)])
            x += w*.91
    for k,mat in enumerate((sky[1],sky[3])):
        p = face(0,101+k*82,1320-422*k)
        for i in range(6):
            a=p+200*i*X
            beam('Viaduct',a,a+202*X,9,17,mat)
            arch(a+100*X-101*Z,99,mat,13,n=9)
            block('Viaduct pile',a-200*Z,(26,36,395),mat)
            for j in range(8):
                block('Parapet',a+X*(j*25)+Z*8,(2,3,17),mat)
            beam('Parapet rail',a+16*Z,a+16*Z+200*X,3,3,mat)


def girder(a,b,h,n,finish=iron):
    for side in (-.5,.5):
        beam('Parallel chord',a+h*side*Z,b+h*side*Z,8,12,finish,1)
        beam('Copper rib',a+h*side*Z-7*Y,b+h*side*Z-7*Y,2,1,brass)
    for i in range(n):
        p = a.lerp(b,i/n)
        q = a.lerp(b,(i+1)/n)
        h0 = h*.47*(-1)**i
        beam('Lattice',p+h0*Z,q-h0*Z,6,7,finish,1)
        block('Fishplate',p+h0*Z-7*Y,(12,3,12),rust,1)
        stud(p+h0*Z-9*Y,2.2)


def support(p,h,mat=iron):
    lathe('Cast pedestal',p,[(26,0),(26,7),(21,12),(19,28),(14,40),(13,h-49),
                            (16,h-39),(20,h-24),(26,h-16),(26,h)],mat,16)
    for z,r in ((6,27),(23,23),(42,17),(h*.73,16),(h-33,20),(h-12,28)):
        barrel('Foot ferrule',p+z*Z,r,6,brass,n=16,bevel=1.2)
        if r>=20:
            for i in range(5):
                v = V((cos(tau*i/10),-sin(tau*i/10),0))
                stud(p+z*Z+r*v,2.1,v)
    for i in range(6):
        v = V((cos(tau*i/12),-sin(tau*i/12),0))
        pipe('Fluting',p+40*Z+v*13,p+v*13+(h-42)*Z,1.4,verdigris,5)


def line(a,b,dip,r,mat):
    sweep('Overhead cable',[a.lerp(b,i/20)-Z*dip*(1-(i/10-1)**2) for i in range(21)],r,mat)


def platform():
    section('20 · Iron road and landing')
    block('Deep fascia',V((600,20,-30)),(1210,520,48),ink,4)
    for i in range(13 if code in ('C04', 'C06') else 19):
        y=-228+28*i
        off = -202 if i%2 else -20
        for j in range(4):
            p = V((off+207+413*j,y,0))
            board(p,412,27.8,0)
            for k in (-1,1):
                for dx in (-198,198):
                    stud(p+k*8*Y+dx*X,.9,Z,chain)
            for j in range(6):
                a=p+V((rng.uniform(-186,111),rng.uniform(-11,11),.23))
                beam('Grain',a,a+X*rng.uniform(14,72),.28,.8,elm if j%3 else brass)
    trim=code in ('C04', 'C06')
    for y in (-220,-175,(108 if trim else 261)):
        block('Deck verge',V((600,y,1)), (1400,17,3), night,.8)
        for k in (-7,7):
            block('Rolled pin line',V((600,y+k,2.6)),(1400,1,1),bright)
        for x in range(12,1203,25):
            stud(V((x,y,2)),2.2,Z)
    centre=ground(*walks[0][:2])
    for r,z,mat in ((63,.4,brass),(59,.8,bright),(56,1,night),(44,1.24,brass),(41,1.6,teal)):
        barrel('City seal',centre+z*Z,r,.42,mat,n=56)
    for i in range(36):
        t=i*tau/36
        block('Graduation',centre+V((cos(t),sin(t),0))*50+Z*1.4,
              (8 if i%3==0 else 3,2,.35),ivory,angle=t)
    ring=[centre+V((cos(t),sin(t),0))*29+Z*1.76 for t in (pi/2,pi*7/6,pi*11/6)]
    for i,j in enumerate(ring):
        beam('Connection',j,ring[(i+1)%3],3.5,.4,brass)
        barrel('Terminal',j,8,.4,bright,n=16)
        barrel('Glass floor',j+Z*.3,5,.6,water)
    if code in ('C04', 'C05', 'C06', 'C07', 'C08', 'C10', 'C11', 'C12'):
        return  # Railings, suspension lines and lighting vary by industry.
    section('21 · Traveller guard rails')
    for x in range(49,1200,100):
        p = V((x,250,0))
        lathe('Guard post',p,[(9,0),(9,5),(5,12),(4,46),(6,49),(6,52)],ink)
        barrel('Rim',p+Z*47,6,3,bright)
    for z in (22,51):
        pipe('Handrail',V((0,250,z)),V((1200,250,z)),3 if z==22 else 5,brass if z==51 else iron)
    for side in (-1,1):
        p=V((600+side*566,82,0))
        support(p,493)
        pipe('Feed riser',p-side*30*X+Y*3,p-side*30*X+Z*470,6,rust,10)
        for z in range(44,453,53):
            barrel('Band',p-side*30*X+Z*z,9,5,bright)
        p-=46*Y
        cage(p+247*Z,16)
        beam('Lamp iron',p+280*Z,p+280*Z+35*Y,5,4,brass)
        pipe('Suspension',p+276*Z,p+269*Z,2,iron)
    a=V((17,86,423))
    girder(a,a+1166*X,45,22,ink)
    for depth,row,r in ((348,51,4.3),(455,32,2.8),(490,64,5.3)):
        high = face(8,row,depth)
        end=face(1190,row-32,depth)
        line(high,end,43,r,chain)
        line(high+Z*16,end+Z*16,43,r*.58,iron)
    for x in ((409,791) if code != 'C03' else (342,858)):
        p=face(x,133 if code!='C03' else 59,188)
        pipe('Lamp pendant',p+25*Z,p+232*Z,2.3,chain)
        barrel('Pendant collar',p+34*Z,6,12,bright,bevel=1.5)
        cage(p,13)
    if code!='C03':
        a=face(60,73,357)
        girder(a,a+1080*X+42*Z,22,34,iron)


def pilaster(p,h,k):
    lathe('Counter ankle',p,[(14,0),(16,4),(16,8),(10,11),(7,h-17),(12,h-10),(13,h)],ink)
    for z,r in ((8,16),(15,10),(h-9,13)):
        barrel('Foot ring',p+Z*z,r,4,brass,bevel=1)
    q=p+Z*(h-31)
    beam('Knee',q,q+k*30*X+27*Z,7,8,iron,1)
    beam('Knee leading edge',q-5*Y,q+k*30*X+27*Z-5*Y,2,3,bright)
    for i in (-1,1):
        stud(q+i*3*X-7*Y,1.6)


def bench(x,width,front,depth,h,finish):
    left=x-width*.5
    p=V((x,front+depth*.5,h))
    for k in (-1,1):
        for y in (front+15,front+depth-15):
            pilaster(V((x+k*(width*.5-18),y,0)),h-11,-k)
    block('Apron rebate',V((x,front+depth*.5,h-36)),(width-36,depth-46,43),iron,3)
    girder(V((left+22,front+12,h-36)),V((left+width-22,front+12,h-36)),33,
           int(width/26),ink)
    block('Deep lip',p-Z*11,(width+3,depth+3,16),coal,4)
    block('Hammered flange',p-Z*7,(width+4,depth+5,9),brass,2)
    block('Oiled table',p-Z*3,(width,depth,7),finish,2)
    for dx in range(-int(width*.5)+8,int(width*.5),24):
        stud(p+X*dx-Y*(depth*.5+3)-Z*7,2)
    # Sampling grid in the table top for the contact and key-light bake.
    nx, ny = max(4,int(width/13)), max(4,int(depth/13))
    coords = [(u*(width-10)/nx-width*.5+5,v*(depth-10)/ny-depth*.5+5,1)
              for v in range(ny+1) for u in range(nx+1)]
    quads = [(v,v+1,v+nx+2,v+nx+1) for v in range(ny*(nx+1)) if v%(nx+1)!=nx]
    mesh('Contact plane',p,coords,quads,finish)
    for k in (-1,1):
        q=V((x+k*width*.43,front+12,h+1.2))
        block('Guard strip',q+Y*(depth*.5-12),(2,depth-18,1.5),bright)
        for j in range(6):
            stud(q+Y*((depth-24)*j/5),1.7,Z)


def plinth(p,r):
    for z,scale,h,m in [(6,1,11,ink),(12,1.025,4,bright),(17,.994,6,teal),(21,.94,3,brass)]:
        barrel('Fitting bed',p+Z*z,r*scale,h,m,n=40,bevel=1.4)
    for i in range(12):
        a=tau*i/12
        stud(p+r*.91*(cos(a)*X+sin(a)*Y)+Z*22,2.3,Z,bright)
    return p+Z*23


def drawbridge():
    for i,x in enumerate(keys):
        bench(x,306,57,152,83,planks[(i+int(code[-1]))%4])
    for x in (420,780):
        p=V((x,150,51))
        for h in (0,17):
            pipe('Coupling tube',p+Z*h-49*X,p+Z*h+49*X,5.5,iron)
            for s in (-1,1):
                barrel('Compression nut',p+Z*h+20*s*X,8,9,brass,X,n=6)


def customs():
    section('30 · Customs gallery')
    drawbridge()
    # An overhanging grille and elevated short rail at the mouth of the rift.
    girder(face(-44,204,640),face(1237,118,640),28,31,night)
    p=face(742,117,592)
    block('Tram window band',p,(129,36,29),elm,5)
    block('Tram crown',p+17*Z,(138,42,8),ink,3)
    for i in range(-3,4):
        block('Tram aperture',p+X*i*17-19*Y,(13,3,22),window if i%3 else teal,2)
    for s in (-1,1):
        barrel('Tram shoe',p-18*Z+44*s*X,8,35,ink,Y)
        dial(p-19*Y-18*Z+44*s*X,5,brass,3,8)
    for x in (127,328,536,665,887,1096):
        a = face(x,242,388)
        beam('Portcullis',a,a+220*Z,9,12,iron,1.5)
        barrel('Spike heel',a+12*Z,10,9,brass,bevel=.8)
        pipe('Fang',a,a-24*Z,8,iron,6,.5)
    for i in range(4):
        a=face(71,248+i*12,382)
        pipe('Guard grille',a,a+1059*X,4.7,iron if i%3 else brass)
    for x in (75,1125):
        p=V((x,202,0))
        support(p,316,night)
        for j in (-1,1):
            q=p+Z*282
            beam('Hanger',q,q+X*j*83+Z*54,9,11,iron,1.4)
            stud(q-19*Y,4)
    for x,k in ((298,-1),(904,1)):
        a=face(x,78,365)
        beam('Service arch',a,a+X*k*195-33*Z,18,20,verdigris,2)
        for i in range(6):
            u=a+(X*k*195-33*Z)*(i/5)
            barrel('Sleeve',u,13,10,brass,X*k*.985-.17*Z,n=12)
    # The opposing arms of the receiving meter carry their own contacts.
    section('31 · Receiving instrument')
    p=plinth(V((240,131,84)),73)
    q=p+Z*100
    block('Oil-filled meter',p+Z*51,(142,69,100),night,11)
    block('Balance rail',p+Z*12,(163,79,19),brass,4)
    barrel('Gauge shoulder',q,76,54,iron,-Y,36,4)
    for s in (-1,1):
        pipe('Insulator',p+s*55*X+8*Z,p+s*55*X+79*Z,13,iron)
        dial(p+s*47*X-38*Y+23*Z,14,bright,13)
        dial(p+s*47*X-45*Y+23*Z,9,night,6)
        line(p+s*47*X-48*Y+23*Z,p+s*107*X-3*Y+36*Z,13,3.5,chain)
        sweep('Coiled probe',[p+s*x*X+z*Z-3*Y for x,z in
                              [(107,36),(117,53),(115,77),(106,92),(94,102),(79,102)]],4,ink)
        barrel('Terminal',q+s*80*X,13,20,brass,X,12,2)
    a=porthole(q-27*Y,72,paper)
    for i in range(25):
        t=pi*(.11+i*.78/24)
        v=X*cos(t)+Z*sin(t)
        pipe('Calibration',a+v*50,a+v*(37 if i%3==0 else 44),1.4,graphite,6)
    for lo,hi,mat in ((.09,.25,verdigris),(.75,.91,red)):
        arch(a,51,mat,2.8,lo*pi,hi*pi,12)
    dial(a-5*Y-6*Z,8,ink,6,14)
    dial(a-8*Y-6*Z,5,bright,4,12)
    plaque(a-19*Z,50,16,'TEST')
    for state,t in [('unread',pi*.5),('fail',pi*.83),('pass',pi*.17)]:
        group=section(code+'_switch_meter_'+state)
        group.hide_viewport=state!='unread'
        group.hide_render=state!='unread'
        origin=a-2*Y-6*Z
        pipe('Index arm',origin,origin+(X*cos(t)+Z*sin(t))*46,4,red,8,1.4)
        pipe('Needle counterweight',origin,origin-(X*cos(t)+Z*sin(t))*9,3,chain)
    section('32 · Signal lantern')
    p=plinth(V((600,131,84)),71)
    lathe('Signal stand',p,[(49,0),(48,7),(26,17),(21,22),(16,65),(31,70)],night,20)
    for i,r in ((12,42),(25,25),(43,20),(51,21)):
        barrel('Signal collar',p+Z*i,r,6,brass,bevel=1.4)
    q=p+112*Z
    barrel('Signal glass housing',q,63,68,teal,Y,n=32,bevel=7)
    a=porthole(q-34*Y,67,night)
    # The hood projects in front of the signal but stops above the reading.
    arch(q-42*Y,72,iron,6,.17*pi,.83*pi,24)
    arch(q-52*Y,72,bright,3,.19*pi,.81*pi,24)
    for i in range(9):
        t=(.17+.66*i/8)*pi
        u=71*(X*cos(t)+Z*sin(t))+q
        pipe('Rain fin',u-50*Y,u+21*Y,3,iron,6)
    for k in (-1,1):
        b=p+X*k*74
        block('Swivel post',b+57*Z,(12,27,111),teal,3)
        dial(b+104*Z-16*Y,13,bright,6,12)
        barrel('Swivel axle',b+104*Z,19,39,brass,X,14,2)
        stud(b+104*Z-21*Y,6)
    for state,mat in (('unread',night),('up',mint),('down',glass)):
        group=section(code+'_switch_glass_'+state)
        group.hide_viewport=state!='unread'
        group.hide_render=state!='unread'
        dial(a,50,mat,4,36)
        arch(a-4*Y,44,ivory,1.45,.58*pi,.83*pi)
        if state=='unread':
            etch(a-4*Y,'?',41,chalk)
        elif state=='up':
            mesh('Upright triangle',a-4*Y,[(-23,0,-15),(23,0,-15),(0,0,24)],[(0,1,2)],night)
        else:
            block('Closed bar',a-4*Y,(55,4,14),coal,2)
    section('33 · The two-byte window')
    p=plinth(V((960,131,84)),72)
    block('Pigeonhole',p+78*Z+15*Y,(169,61,146),night,10)
    block('Grille recess',p+101*Z-15*Y,(148,6,86),black,2)
    for i in range(-4,5):
        q=p+i*16*X-22*Y+93*Z
        pipe('Grille bar',q-42*Z,q+54*Z,3,brass)
        for dz in (19,47):
            barrel('Grille ring',q+dz*Z,5,5,bright)
    for z in (69,112,144):
        q=p+z*Z-26*Y
        block('Grille strap',q,(171,9,11),rust,2)
        for k in (-72,-24,24,72):
            stud(q+X*k-5*Y,3)
    for k in (-1,1):
        block('Scroll pedestal',p+Z*48+X*k*79-24*Y,(13,25,97),brass,3)
        dial(p+Z*76+X*k*81-39*Y,10,bright,12)
    # Paper is bent clear of the slot into a tilted inspection tray.
    origin=p+58*Z-56*Y
    punch=origin+VIEW*6
    tray=block('Leaf tray',origin,(151,9,62),chain,4)
    tray.rotation_euler.x=tilt*-1
    for name,mat,w,d,h,point in [
        ('Cut edge',brass,143,3,56,origin+VIEW*4),
        ('NQ strip',paper,137,1.5,52,punch)]:
        block(name,point,(w,d,h),mat,1).rotation_euler.x=-tilt
    for i in range(-5,6):
        for k in (-1,1):
            barrel('Punch',punch+X*i*12+UP*k*21+VIEW*1.5,1.8,1,elm,VIEW,8)
    etch(punch+VIEW*2,'4E 51',20.5,black,UP,wide=.74,stroke=.149,tracking=.42)
    for s in (-1,1):
        barrel('Sheet reel',p+X*s*70-31*Y+86*Z,14,26,bright,X,16,1)
    q=p+Z*176-32*Y
    plaque(q,150,39,'NQ')
    for k in (-1,1):
        pipe('Plaque foot',q+64*k*X-18*Z,q+64*k*X-57*Z,3.7,brass)
    section('34 · Coupler and courier line')
    a=V((6,-126,63))
    sweep('Copper chute',[a+V(v) for v in ((-36,0,0),(32,0,0),(65,6,8),(79,26,31),
                                               (80,62,47),(80,119,57))],29,rust,16)
    for i in (0,25,45):
        barrel('Bell flange',a+X*i,34,7,bright,X,16,1.5)
    q=a+80*X+116*Y+57*Z
    barrel('Tube joint',q,34,19,brass,Y,20,3)
    barrel('Rubber gasket',q-21*Y,32,8,ink,Y,18,1)
    block('Chute junction',q+12*Y,(76,24,80),night,6)
    for side in (-1,1):
        block('Chute brace',q+34*X*side-57*Z,(6,15,123),brass,2)
        for z in (31,-24):
            stud(q+32*side*X+z*Z,3)
    for i in range(5):
        for side in (-1,1):
            a1=a+55*X+17*Y
            block('Collar relief',a1+X*(i*5-11)+Z*28+Y*side*8,(3,13,4),rust,.7)
    # Positions for T115. The mounted enamel sign is the architectural lintel.
    for number, at in enumerate([
        V((870,103,84)),p,V((1053,118,84)),V((304,78,84)),V((75,28,0)),
        face(600,91,247),V((1120,41,0)),V((495,154,84)),a,V((127,170,84))
    ],1):
        fitting(number,at)



def forge_mouth(p, w):
    for k in (-1,1):
        block('Flue wall',p+k*w*X,(29,80,329),chain,5)
        for z in (-100,0,100):
            block('Kiln strap',p+k*w*X+z*Z,(38,90,15),iron,3)
            stud(p+k*w*X+z*Z-46*Y,4)
    # Banks of glowing hot stock, in open cooling racks behind each press.
    for j in range(10):
        q=p+(j*22-135)*Z
        r=(w-10)*(1-.05*(j%4))
        beam('Round stock',q-r*X,q+r*X,10,10,fire if j%3 else flame,2)
        if j%3==1:
            beam('Sleeve',q-r*X-6*Y,q+r*X-6*Y,4,4,glass,1)
    for i in range(13):
        q=p+X*(i-6)*w/6-29*Y
        pipe('Grate',q-156*Z,q+108*Z,4.3,ink)
    block('Heat shield',p+Z*121,(w*2+10,120,40),ink,7)
    for z in (106,131):
        block('Burnt edge',p+Z*z-61*Y,(w*2+14,4,7),rust,1)
    for k in (-1,1):
        q=p+k*X*w*.45+139*Z
        lathe('Vent stack',q,[(35,0),(31,19),(22,28),(19,145)],ink,14)
        for z in (27,57,88,133):
            barrel('Chimney band',q+z*Z,24,9,brass,bevel=2)
    light('Cooling rack',p-51*Y,'ff5014',78)


def chain_drop(p,n):
    for k in range(n):
        q=p-9*k*Z
        direction = X if k%2 else Y
        loop = [q+direction*(3.7*cos(i*tau/10))+6.5*Z*sin(i*tau/10) for i in range(11)]
        sweep('Chain link',loop,1.4,brass if k%7==0 else iron,5)


def foundry():
    section('40 · The hot line')
    drawbridge()
    for i,x in enumerate((156,596,1034)):
        forge_mouth(face(x,207,547),99+i*7)
    for i,x in enumerate((76,455,754,1128)):
        a = face(x,44,331)
        chain_drop(a,29-i)
        cog(a-32*Y,40 if i%2 else 32)
        block('Gantry brace',a+43*Z,(23,30,95),night,4)
    for k in (-1,1):
        p=face(600,117,312)
        a=p+X*482*k+94*k*Z
        beam('Overhead air main',p,a,14,13,chain,2)
        for i in range(4):
            barrel('Compression band',p.lerp(a,.16+i*.25),12,9,brass,(a-p).normalized())
    section('41 · The field press')
    foot=V((240,132,84))
    block('Die block',foot+11*Z,(210,91,19),ink,5)
    block('Die edging',foot+21*Z,(203,80,7),bright,2)
    block('Spring mat',foot+25*Z,(192,74,5),night,1)
    for k in (-1,1):
        p=foot+X*k*91
        lathe('Press column',p,[(19,15),(21,28),(16,34),(13,155),(18,166)],teal,18)
        for z in (23,42,133,151):
            barrel('Pressure collar',p+z*Z,18,10,brass,bevel=2,n=16)
        for dx in (-7,0,7):
            pipe('Oil channel',p+dx*X-12*Y+Z*48,p+dx*X-12*Y+125*Z,1.6,zinc,6)
        for dx in (-22,22):
            stud(p+X*dx-30*Y+18*Z,3,Z)
        v=p+X*k*21+143*Z
        barrel('Flywheel axle',v,12,55,iron,X,16,2)
        q=v+X*k*16-26*Y
        cog(q,29)
    q=foot+163*Z
    block('Press cap',q,(206,75,38),teal,10)
    for z in (-17,17):
        block('Bronze cross member',q+Z*z,(214,78,7),brass,2)
    plaque(q-37*Y,136,28,'FRAME')
    barrel('Press head',q+25*Z,47,20,night,n=24,bevel=4)
    for x in (-66,66):
        barrel('Pressure screw',q+X*x+26*Z,10,18,bright,n=6)
    lathe('Cylinder',q,[(38,-68),(43,-60),(32,-45),(36,-27),(55,-22)],rust,22)
    for z in (-49,-55,-61):
        barrel('Pressure ring',q+Z*z,43,4,bright,n=20)
    block('Platen',q-69*Z,(143,73,12),iron,3)
    for x in range(-62,63,25):
        block('Stamp tooth',q-78*Z+X*x,(21,59,8),bright,2)
    # Small exploded frame. Heights and spacing identify components;
    # engravings give octet lengths. Nothing here asserts a delivery.
    for i, (offset,width,value) in enumerate([
        (-62,19,'6'),(-39,19,'6'),(-18,14,'2'),(8,30,'40'),(37,19,'6'),(60,19,'4')
    ]):
        p=foot+offset*X-25*Y+(49+(i==3)*7)*Z
        barrel('Die spring',p-16*Z,4.5,22,ink,n=8)
        for z in (-23,-17,-11):
            barrel('Return winding',p+z*Z,5.5,2,bright,n=8)
        block('Hardened type',p,(width,33,22),brass if i!=3 else verdigris,1.5)
        block('Die face',p-17*Y,(width-2,2,19),teal if i==3 else chain,1)
        etch(p-18.6*Y,value,11,chalk,stroke=.137)
        for k in (-1,1):
            block('Cheek',p+X*k*(width*.5-1)+11*Z,(1,31,2),bright)
    hidden = section(code+'_switch_loaded')
    hidden.hide_render = hidden.hide_viewport = True
    q=foot+X*8-Y*31+68*Z
    block('Loaded strip',q,(29,24,2.4),paper,.9)
    etch(q+2*Z,'NQ',10,black,Y)
    section('42 · Receiver and ride')
    p=plinth(V((600,133,84)),74)
    block('Gear housing',p+Z*54,(135,55,108),night,6)
    for j in range(-6,7):
        block('Vent',p+j*9*X-30*Y+18*Z,(4,5,22),brass,1)
    q=p+Z*102
    for k in (-1,1):
        v=q+X*k*57
        barrel('Flywheel',v,57,85,iron,Y,n=32,bevel=5)
        for dy in (-32,32):
            barrel('Shoulder',v+dy*Y,61,10,bright,Y,n=32,bevel=2)
        cog(v-Y*47,52)
        for i in range(22):
            w=X*cos(i*tau/22)+Z*sin(i*tau/22)
            pipe('Roller key',v+w*57-31*Y,v+w*57+31*Y,2.25,brass,6)
    for sign in (-1,1):
        v=q+sign*Z*65-Y*34
        beam('Transport belt',v-57*X,v+57*X,4,23,elm,.7)
        arch(q-34*Y+X*57*sign,65,brass,3,-pi*.5 if sign==1 else pi*.5,
             pi*.5 if sign==1 else pi*1.5,26)
        for x in range(-48,50,15):
            block('Splice',v+X*x,(4,26,5),bright,1)
    plate=p+Z*36-Y*56
    plaque(plate,124,21,'RECEIVER')
    group=section(code+'_switch_printed')
    group.hide_render=group.hide_viewport=True
    block('Receiver ribbon',p+Z*157-62*Y,(110,25,3),paper,1)
    etch(p+Z*159-62*Y,'NQ',14,black,Y)
    section('43 · Clerk’s bindery')
    p=plinth(V((960,131,84)),77)
    lathe('Lectern',p,[(39,0),(29,10),(19,19),(15,74),(42,88)],teal,18)
    for z in (22,60,75):
        barrel('Lectern trim',p+z*Z,22 if z!=75 else 33,6,bright,n=18)
    middle=p+92*Z-9*Y+VIEW*43
    for k in (-1,1):
        v=middle+X*49*k+Y*12
        # Each volume retains the sewn spine, the covers, the page block
        # and the roll where the right and left gatherings bend inward.
        def leaf(name,w,d,h,mat,shift,bevel):
            b=block(name,v+VIEW*shift,(w,d,h),mat,bevel)
            b.rotation_mode='QUATERNION'
            b.rotation_quaternion=Quaternion(Z,-k*.17) @ Quaternion(X,-tilt)
        leaf('Oxhide board',103,17,126,elm,-13,4)
        leaf('Embossed border',101,13,123,brass,-7,3)
        leaf('Page edges',96,17,116,paper,0,3)
        leaf('Open page',95,3,115,ivory,9,1)
        for i in range(11):
            a=v+VIEW*12+UP*(-41+8*i)-X*34
            b=a+X*66
            beam('Score rule',a+k*5*VIEW,b-k*5*VIEW,1.2,1,elm if i%4==2 else rust)
        for j in range(3):
            stud(v+UP*48+X*(j*12-14)+14*VIEW,2,VIEW,rust)
    pipe('Spine',middle-UP*68,middle+UP*68,8,carmine,12)
    for k in (-1,1):
        for j in (48,56):
            barrel('Spine band',middle+UP*j*k,9,4,bright,UP)
    a=middle+46*X-23*UP+26*VIEW
    b=a+86*UP+54*X
    pipe('Nib',a,b,2.6,chain,8,.9)
    for i in range(17):
        for k in (-1,1):
            c=a.lerp(b,.22+.047*i)
            feather=15*(1-(i/10-.55)**2)
            pipe('Quill',c,c+k*X*feather+UP*11,2.3,water if k==1 else verdigris,5,.6)
    group=section(code+'_switch_stamped')
    group.hide_render=group.hide_viewport=True
    q=middle-24*X-22*UP+18*VIEW
    barrel('Wax seal',q,19,7,red,VIEW,18,1.5)
    etch(q+5*VIEW,'O01',8,ivory,UP)
    section('44 · Service hatch')
    a=V((102,-55,0))
    block('Hatch rebate',a+Z*3,(156,117,6),night,2)
    block('Hatch floor',a+Z*6,(141,101,4),black,1)
    for i in range(-4,5):
        block('Hatch grille',a+Y*i*10+Z*10,(135,4,4),iron,1)
    for k in (-1,1):
        block('Grate frame',a+69*k*X+Z*9,(8,104,12),brass,2)
        block('Hinge bed',a+54*k*Y+Z*8,(154,12,11),rust,2)
        for sign in (-1,1):
            stud(a+X*69*k+Z*14+sign*53*Y,3,Z,bright)
            centre=a+X*k*39+Z*14+54*sign*Y
            barrel('Hinge',centre,6,36,brass,X,n=12,bevel=1)
            barrel('Hinge ring',centre,7,9,iron,X,n=12)
        for j in (-32,0,32):
            stud(a+X*69*k+Z*14+Y*j,2,Z)
    for number,at in enumerate([
        foot,V((1083,134,84)),V((152,88,84)),foot-62*X+49*Z-25*Y,
        foot-39*X+49*Z-25*Y,foot-18*X+49*Z-25*Y,foot+8*X+56*Z-25*Y,
        V((860,85,84)),V((387,141,84)),V((1109,11,0)),V((83,7,0)),
        V((485,129,84)),V((600,205,84)),V((715,135,84)),V((600,133,107))
    ],11):
        fitting(number,at)



def hall_pier(p):
    lathe('Gallery column',p,[(20,0),(22,13),(16,19),(12,38),(10,165),
                              (13,182),(19,196),(22,211)],night,12)
    for z in (13,30,170,188,208):
        barrel('Collar',p+z*Z,23 if z in (13,208) else 16,6,brass,n=12,bevel=1)
    for k in (-1,1):
        pipe('Chased edge',p+X*k*6-9*Y+30*Z,p+X*k*6-9*Y+169*Z,1.25,bright,6)
        beam('Haunch',p+Z*164,p+X*k*38+Z*215,7,6,iron,1.2)
        stud(p+X*k*7+169*Z-13*Y,2)


def exchange():
    section('50 · Bell district')
    # Five bay windows behind the counter. Even when the switches are
    # hidden, each cassette has a bezel, blind, lamp glass and delivery slot.
    for i,x in enumerate((255,427.5,600,772.5,945)):
        section('51 · Port '+str(i+1))
        p=face(x,112,291)
        marker('door_'+str(i),p,'CUBE',.3)
        block('Recessed door',p+40*Y-48*Z,(151,58,207),teal,9)
        shade=night if i!=3 else ink
        block('Window bed',p+13*Y-52*Z,(137,26,186),shade,7)
        dial(p+34*Y+18*Z,72,iron,50,36)
        dial(p+10*Y+18*Z,66,teal,12,36)
        for rad,thick,m in ((73,6,ink),(66,3,bright),(52,3,brass)):
            arch(p+Z*18,rad,m,thick,n=23)
        # An iron fanlight with copper muntins.
        for k in range(7):
            t=pi*(.1+k*.8/6)
            v=cos(t)*X+sin(t)*Z
            pipe('Sunray',p+Z*18+v*17,p+Z*18+v*55,2.5,brass,6)
        for k in (-1,1):
            pipe('Letter rail',p+X*65*k+18*Z,p+X*65*k-131*Z,3.3,brass)
            for z in (-119,-54,19):
                barrel('Sleeve',p+X*65*k+z*Z,6,10,bright,n=10)
        plaque(p-6*Y,117,47)
        q=porthole(p-65*Z-6*Y,28,iron)
        arch(q-2*Y,19,verdigris,1.6,.54*pi,.89*pi)
        stud(q-4*Y,4)
        for k in (-1,1):
            pipe('Guard',q+X*23*k-3*Y,q-3*Y,1.7,chain,6)
            pipe('Guard',q+Z*23*k-3*Y,q-3*Y,1.7,chain,6)
        block('Bronze slot trim',p-116*Z,(103,15,17),brass,3)
        block('Letter slot',p-116*Z-8*Y,(88,5,9),black,2)
        for direction,k,m in [('in',-1,mint),('out',1,glass)]:
            group=section(code+'_switch_'+direction+'_'+str(i))
            group.hide_viewport=group.hide_render=True
            at=q-8*Y
            dial(at,24,m,7,24)
            mesh('Arrow',at-5*Y,[
                (-14,0,-1*k),(0,0,16*k),(14,0,-1*k),(6,0,-1*k),
                (6,0,-16*k),(-6,0,-16*k),(-6,0,-1*k)],
                [(0,1,2),(3,4,5,6)],night)
    section('52 · Register gallery')
    for i in range(6):
        x=168.75+i*172.5
        p=V((x,290,0))
        hall_pier(p)
        q=p+Z*212
        block('Clerestory plinth',q,(49,44,15),rust,3)
        for r,z,mat in ((20,16,teal),(24,25,brass),(17,37,teal)):
            barrel('Finial footing',q+r*.08*Y+z*Z,r,13,mat,bevel=2)
        lathe('Finial',q+40*Z,[(17,0),(20,4),(19,12),(12,21),(4,26),(2,48)],bright,12)
    for x in (102,1098):
        p=V((x,199,0))
        support(p,353,teal)
        for k in range(6):
            v=p+Y*23+Z*(136+24*k)
            pipe('Chime',v+X*11,v+X*46,7,brass,10)
            barrel('Reed',v+X*45,10,4,bright,X,10)
    for k in (-1,1):
        a=face(600,24,303)
        b=face(600+k*504,92,303)
        girder(a,b,25,21,iron)
        beam('Gable ridge',a+Z*18,b+Z*18,10,24,brass,2)
        pipe('Bell cable',a+Z*33,b+Z*33,3,verdigris)
        a=face(600,37,260)
        line(a,a+k*506*X,32,3,brass)
    # Marble counter, mechanical terminals, handles and the cast-iron safe
    # on the near side are separate from the gallery.
    section('53 · Chequered counter')
    bench(600,785,75,129,79,verdigris)
    for i in range(5):
        x=300+150*i
        q=V((x,88,37))
        block('Drawer housing',q,(142,39,49),night,4)
        block('Drawer front',q-21*Y,(127,7,40),elm,2)
        block('Facing',q-26*Y,(119,4,30),teal,1.4)
        block('Fingerprint plate',q-28*Y,(56,3,25),brass,1)
        block('Drawer field',q-30*Y,(51,2,21),chain,1)
        for k in (-1,1):
            dial(q+X*k*39-32*Y,7,brass,7,10)
        pipe('Drawer pull',q-39*Y-40*X,q-39*Y+40*X,4,bright)
    for x in (325,397):
        p=V((x,137,80))
        plinth(p,35)
        lathe('Bell',p,[(34,22),(35,25),(31,31),(28,34),(24,48),(23,56),
                        (19,65),(8,71),(6,75)],brass,25)
        for z,r,m in ((27,36,bright),(33,30,rust),(63,22,bright),(73,10,ink)):
            barrel('Bell lip',p+z*Z,r,3,m,n=24,bevel=.7)
        pipe('Clapper stem',p+73*Z,p+89*Z,4,brass)
        barrel('Bell button',p+87*Z,10,7,bright,bevel=1.5)
    section('54 · The letter under glass')
    p=V((600,137,80))
    a=plinth(p,63)
    block('Catalogue easel',a+19*Z,(46,33,38),elm,4)
    for k in (-1,1):
        q=a+X*k*59
        barrel('Envelope crank',q+24*Z,7,54,brass)
        barrel('Envelope stop',q+51*Z,11,26,iron,X,n=12,bevel=2)
        dial(q+52*Z-7*Y,7,bright,5)
    q=V((600,109,146))
    for w,d,h,mat,z in [(137,17,75,night,-7),(131,6,69,bright,2),(123,5,61,paper,7)]:
        block('Envelope stock',q+VIEW*z,(w,d,h),mat,1.9).rotation_euler.x=-tilt
    front=q+VIEW*10
    for k in (-1,1):
        beam('Fold',front+X*k*60+UP*29,front-UP*9,2.6,2.3,elm)
        beam('Fold',front+X*k*60-UP*29,front+X*k*27+UP*7,2,1.8,elm)
    barrel('City wax',front+VIEW*2-UP*10,15,5,red,VIEW,24,1)
    etch(front+VIEW*5-UP*10,'NQ',8,ivory,UP,stroke=.143)
    for s in (-1,1):
        b=front+X*s*47-UP*2
        barrel('Roller',b+UP*35,6,31,brass,X,12,1)
        for k in (-1,1):
            barrel('Roller shoulder',b+UP*35+X*13*k,8,5,bright,X,12)
    section('55 · Ten-tick escapement')
    p=V((855,131,80))
    plinth(p,60)
    for k in (-1,1):
        barrel('Escapement support',p+29*X*k+46*Z,9,51,teal,n=16,bevel=1)
        for z in (25,37,62):
            barrel('Sleeve',p+29*X*k+z*Z,11,5,brass,n=16)
    q=p+84*Z
    barrel('Clock case',q,55,44,iron,Y,n=32,bevel=3)
    a=porthole(q-23*Y,54,paper)
    for i in range(20):
        v=X*cos(i*tau/20)+Z*sin(i*tau/20)
        beam('Graduation',a+v*(27 if i%2==0 else 32),a+v*37,2.2,2.1,elm)
    for t,r in ((pi*.33,28),(pi*.78,21)):
        pipe('Escapement arm',a-2*Y,a-2*Y+r*(X*cos(t)+Z*sin(t)),3,night,7,1)
    dial(a-3*Y,6,chain,5,12)
    stud(a-6*Y,3)
    for k in (-1,1):
        cog(q+66*k*X-11*Y-21*Z,20)
        pipe('Pinion shaft',q+44*k*X-19*Z,q+71*k*X-19*Z,6,brass)
    lathe('Winder',q+54*Z,[(8,0),(6,4),(8,12),(9,15)],bright)
    section('56 · Message chute')
    p=V((1129,-97,0))
    for i in range(7):
        barrel('Bellrope spool',p+(10+6*i)*Z,31,5,chain,n=28,bevel=1.5)
    for z in (6,54):
        barrel('Spool keeper',p+z*Z,42,6,ink,n=24,bevel=2)
        barrel('Spool band',p+z*Z,43,2,bright,n=24)
    sweep('Bight',[p+Y*31+V((0,0,24)),p+Y*59+22*Z,p+Y*79+56*Z,p+Y*76+410*Z],3.4,elm)
    barrel('Cheek',p+Z*57,36,3,planks[3],n=24,bevel=1)
    for i in range(12):
        a=i*tau/12
        stud(p+Z*58+31*(X*cos(a)+Y*sin(a)),2.3,Z)
    barrel('Spindle',p+Z*44,11,58,brass,n=12,bevel=2)
    barrel('Axle',p+Z*74,6,3,ink,n=6,bevel=.7)
    for number,at in enumerate([
        V((515,93,80)),q,V((916,123,80)),V((325,137,80)),V((704,139,80)),
        V((486,147,80)),V((716,163,80)),V((1091,80,0)),V((246,130,80)),
        V((750,84,30)),V((263,95,80)),V((940,152,80)),V((363,186,80)),
        V((790,164,80)),V((586,184,80)),V((1021,102,0))
    ],26):
        fitting(number,at)


if code == 'C01':
    keys = (240,600,960)
    walks = [(758,431,-1),(397,419,-1),(468,426,1),(828,419,1)]
    cast = {'CH06': V((419,231,0)), 'CH07': V((1065,171,84))}
    lens = (V((960,75,165)),3.16)
    survey()
    gorge()
    platform()
    customs()
elif code == 'C02':
    keys = (240,600,960)
    walks = [(758,431,-1),(397,419,-1),(468,426,1),(828,419,1)]
    cast = {'CH08': V((76,28,0)), 'CH09': V((419,231,0)), 'CH10': V((780,231,0))}
    lens = (V((240,88,140)),3.1)
    survey()
    gorge()
    platform()
    foundry()
elif code == 'C03':
    keys = (360,600,840)
    walks = [(115,421,-1),(175,391,1),(485,413,1),(1032,395,-1)]
    cast = {'CH05': V((721,126,80)), 'CH11': V((170,37,0))}
    lens = (V((600,109,146)),3.98)
    survey()
    gorge()
    platform()
    exchange()
elif code in ('C10', 'C11', 'C12'):
    from types import SimpleNamespace
    sys.path.insert(0,str(root))
    import stations
    kit = SimpleNamespace(**globals())
    keys, walks, cast, lens = stations.plan(kit)
    survey()
    gorge()
    platform()
    stations.furnish(kit)
elif code in ('C07', 'C08'):
    from types import SimpleNamespace
    sys.path.insert(0,str(root))
    import heights
    kit = SimpleNamespace(**globals())
    keys, walks, cast, lens = heights.plan(kit)
    survey()
    gorge()
    platform()
    heights.furnish(kit)
elif code in ('C04', 'C05', 'C06'):
    from types import SimpleNamespace
    sys.path.insert(0,str(root))
    import waterside
    # The station builders receive these same material instances, drawing
    # functions and the registered world. No scan or mutation of another file.
    kit = SimpleNamespace(**globals())
    keys, walks, cast, lens = waterside.plan(kit)
    survey()
    gorge()
    platform()
    waterside.furnish(kit)

# The existing apprentice and Photon are removable scale references. Their
# untouched shared GLBs play in the browser, so the room export contains
# only the new folded scarf, lenses and worn satchel fittings.
section(code + '_tailoring')
standing = bpy.data.objects[code + '_walk_entry'].location*60+X*600
heading = Quaternion(Z, -.36)
def local(x, y, z):
    return standing+heading @ V((x, y, z))


p = local(0, 0, 79.8)
for z, r, h, m in [(-2, 12, 6, cloth), (1, 12.5, 5, scarf), (3, 11.5, 2.2, bright)]:
    barrel('Knitted collar', p+z*Z, r, h, m, n=16, bevel=.74)
# A folded swallowtail running clear of the left forearm.
ribbon = [(-7, 2, 82), (-18, 2, 79), (-29, 5, 79.5), (-39, 3, 84), (-50, 1, 83)]
for i, m in enumerate((scarf, cloth, scarf)):
    pts = []
    for j, (x, y, z) in enumerate(ribbon):
        scallop = (8 if i == 1 else -4) if j == 4 else 0
        pts.extend([local(x+scallop, y+i*2-.8, z-i*5)-p,
                    local(x+scallop, y+i*2+1.2, z-i*5-6)-p])
    silk = mesh('Folded tail', p, pts, [(2*j, 2*j+1, 2*j+3, 2*j+2) for j in range(4)], m)
    silk.modifiers.new('Woven thickness', 'SOLIDIFY').thickness = .019
    if i == 0:
        sweep('Stitched hem', [p+u for u in pts[::2]], .68, bright, 5)
for k in (-1, 1):
    lens = local(k*4.4, -8.75, 100.4)
    barrel('Brass bezel', lens, 4.25, 2.1, bright, heading @ -Y, n=12)
    barrel('Goggle lens', lens-heading @ Y*1.15, 3.1, 1.6, water, heading @ -Y, n=12)
    stud(lens-heading @ Y*2+Z*1.1-X*.9, .94, heading @ -Y, ivory)
block('Folding case', local(16, -4, 55), (17, 13, 14), elm, 2, -.36)
block('Satchel flap', local(16, -7, 60), (18, 10, 7), bark, 1, -.36)
for k in (-1, 1):
    block('Leather keeper', local(16+4*k, -12, 56), (2.6, 1.6, 11), rust, .5, -.36)
    block('Fastener', local(16+4*k, -13, 56), (3, 1.6, 4), bright, .5, -.36)

preview = section('99 · Cast for scale · excluded from bake')
for actor in ('CH01', 'CH03'):
    file = root.parents[2]/'public/assets/models'/(actor+'.glb')
    # Blender may evaluate the first imported walk clip immediately.
    # Reinstate the shared GLB's neutral pose after removing its animation.
    glb = file.read_bytes()
    length = int.from_bytes(glb[12:16], 'little')
    nodes = {n['name']: n for n in json.loads(glb[20:20+length])['nodes']}
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.import_scene.gltf(filepath=str(file), import_select_created_objects=True)
    for imported in bpy.context.selected_objects:
        imported.animation_data_clear()
        node = nodes[imported.name]
        x, y, z = node.get('translation', (0, 0, 0))
        imported.location = (x, -z, y)
        x, y, z, w = node.get('rotation', (0, 0, 0, 1))
        imported.rotation_mode = 'QUATERNION'
        imported.rotation_quaternion = (w, x, -z, y)
        x, y, z = node.get('scale', (1, 1, 1))
        imported.scale = (x, z, y)
        for group in list(imported.users_collection):
            group.objects.unlink(imported)
        preview.objects.link(imported)
        if not imported.parent:
            imported.location = metres(standing)
            imported.rotation_mode = 'XYZ'
            imported.rotation_euler.z = -.36 if actor == 'CH01' else -.37
            if actor == 'CH03':
                imported.location = bpy.data.objects[code + '_photon_entry'].location
bpy.ops.object.select_all(action='DESELECT')

# Open to the registered shot. No scripts, addons or external dependencies
# are embedded in the editable source.
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.region_3d.view_perspective = 'CAMERA'
            space.overlay.show_overlays = False
            space.shading.color_type = 'MATERIAL'
            space.shading.light = 'STUDIO'
            space.shading.show_cavity = True
            space.shading.cavity_type = 'BOTH'
            space.shading.show_shadows = True
bpy.context.preferences.filepaths.save_version = 0
print('Saving', len(bpy.data.objects), 'objects', flush=True)
bpy.ops.wm.save_as_mainfile(filepath=str(destination), compress=True)
