# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Low-poly, editable parts for the Underworld. Blender coordinates, in metres.

Each helper returns an ordinary mesh. Parent it to the named local socket from
build.py. All dimensions are final, not unapplied scale. See README.md.
"""
import math
import bpy
import bmesh
from mathutils import Matrix, Vector


def material(name, color, metal=0, rough=.55, emission=0):
    """A named sRGB hex finish. Reusing a name reuses the same finish."""
    key = 'NQ4_' + name
    if key in bpy.data.materials:
        return bpy.data.materials[key]
    color = color.lstrip('#')
    rgb = [int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    linear = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in rgb]
    mat = bpy.data.materials.new(key)
    mat.diffuse_color = (*linear, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    for k, value in [('Base Color', (*linear, 1)), ('Metallic', metal), ('Roughness', rough),
                     ('Emission Color', (*linear, 1)), ('Emission Strength', emission)]:
        bsdf.inputs[k].default_value = value
    return mat


def palette():
    for finish in (
        ('iron', '22323b', .45, .5), ('black', '101e25', .18, .57),
        ('steel', '496269', .38, .45), ('enamel', '11615c', .22, .31),
        ('patina', '408e82', .26, .55), ('copper', 'b5693f', .55, .38),
        ('brass', 'd4964f', .6, .36), ('gold', 'edc079', .48, .31),
        ('umber', '71402d', .26, .57), ('leather', '954f2d', 0, .67),
        ('cream', 'f0d4a3', .04, .58), ('cloth', '1f6568', 0, .82),
        ('scarf', 'c75329', .02, .66), ('glass', '54acb1', .34, .19),
    ):
        material(*finish)


def _object(parent, name, data, finish, loc, rot):
    obj = bpy.data.objects.new('NQ4_' + name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location, obj.rotation_euler = loc, rot
    data.materials.append(bpy.data.materials['NQ4_' + finish] if isinstance(finish, str) else finish)
    return obj


def mesh(parent, name, verts, faces, finish, loc=(0, 0, 0), rot=(0, 0, 0), smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    if smooth:
        for p in data.polygons:
            p.use_smooth = True
    return _object(parent, name, data, finish, loc, rot)


def _primitive(parent, name, bm, finish, loc, rot, bevel=0, smooth=False):
    data = bpy.data.meshes.new(name)
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect='EDGES',
                        clamp_overlap=True, profile=.5)
    bm.normal_update()
    if smooth:
        for f in bm.faces:
            f.smooth = True
    bm.to_mesh(data)
    bm.free()
    data.update()
    return _object(parent, name, data, finish, loc, rot)


def box(parent, name, loc, size, finish, bevel=0, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((*size, 1)))
    return _primitive(parent, name, bm, finish, loc, rot, bevel)


def cyl(parent, name, loc, r, depth, finish, rot=(0, 0, 0), sides=12, bevel=0, top=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=sides,
                          radius1=r, radius2=r if top is None else top, depth=depth)
    return _primitive(parent, name, bm, finish, loc, rot, bevel)


def sphere(parent, name, loc, radii, finish, rot=(0, 0, 0), sides=12, rings=7):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=sides, v_segments=rings, radius=1,
                              matrix=Matrix.Diagonal((*radii, 1)))
    return _primitive(parent, name, bm, finish, loc, rot, smooth=True)


def rod(parent, name, a, b, r, finish, sides=10):
    a, b = Vector(a), Vector(b)
    return cyl(parent, name, (a + b) / 2, r, (b - a).length, finish,
               (b - a).to_track_quat('Z', 'Y').to_euler(), sides)


def ring(parent, name, loc, radius, tube, finish, rot=(0, 0, 0), sides=24, section=6):
    verts, faces = [], []
    for i in range(sides):
        theta = math.tau * i / sides
        for j in range(section):
            phi = math.tau * j / section
            rho = radius + tube * math.cos(phi)
            verts.append((rho * math.cos(theta), rho * math.sin(theta), tube * math.sin(phi)))
            a = i * section + j
            b = ((i + 1) % sides) * section + j
            n = (j + 1) % section
            faces.append((a, b, b - j + n, a - j + n))
    return mesh(parent, name, verts, faces, finish, loc, rot, True)


def cable(parent, name, points, radius, finish, steps=5):
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.resolution_u = steps
    curve.bevel_depth, curve.bevel_resolution = radius, 1
    curve.use_fill_caps = True
    spline = curve.splines.new('BEZIER')
    spline.bezier_points.add(len(points) - 1)
    for point, coords in zip(spline.bezier_points, points):
        point.co = coords
        point.handle_left_type = point.handle_right_type = 'AUTO'
    return _object(parent, name, curve, finish, (0, 0, 0), (0, 0, 0))
