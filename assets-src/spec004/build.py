# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Rebuild Underworld.blend and its two optional, uncounted attachments.

blender -b --factory-startup --disable-autoexec -noaudio --python-exit-code 1 --python assets-src/spec004/build.py
Append -- --export to regenerate GLBs from edits in the existing master.
"""
import hashlib
import json
from pathlib import Path
import runpy
import struct
import sys

import bpy
from mathutils import Vector

SOURCE = Path(__file__).resolve().parent
ROOT = SOURCE.parents[1]
MASTER = SOURCE / 'Underworld.blend'
EXPORT = ROOT / 'public/assets/models/detail'
PREFIX = 'trim__'
# Do not shadow Python's platform module when importing the helpers.
sys.path.append(str(SOURCE))
import detail


def attach_to(name):
    socket = bpy.data.objects.get(name)
    assert socket is not None, name
    existing = bpy.data.objects.get(PREFIX + name)
    if existing:
        assert existing.parent == socket
        return existing
    new = bpy.data.objects.new(PREFIX + name, None)
    new.empty_display_size = .08
    new.parent = socket
    bpy.context.scene.collection.objects.link(new)
    return new


def assemble():
    # Keep the verified masters intact. The full composition gives artists
    # context to edit each fitting at its actual joint, pose, scale and camera.
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE.parent / 'rooms/R01.blend'), load_ui=False, use_scripts=False)
    scene = bpy.context.scene
    scene['copyright'] = 'Copyright 2026 John Capobianco. CC BY 4.0'
    scene['assembly'] = 'Only trim__ children ship in optional detail. Base R01, CH01 and CH03 are references.'
    stage = json.loads((ROOT / 'content/spec001/presentation/R01.json').read_text())
    for model in stage['models']:
        if not model['character']:
            continue
        path = ROOT / 'public/assets/models' / (model['semanticId'].split(':')[1] + '.glb')
        before = set(scene.objects)
        bpy.ops.import_scene.gltf(filepath=str(path))
        added = set(scene.objects) - before
        x, y, z = model['position']
        for obj in added:
            if obj.parent not in added:
                obj.location += Vector((x, -z, y))
    detail.palette()
    for filename in ('platform.py', 'instruments.py', 'fixtures.py', 'apprentice.py'):
        runpy.run_path(str(SOURCE / filename))['build'](attach_to)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    scene.frame_set(1)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(MASTER), compress=True, relative_remap=False)


def batch(root):
    """Bake each mount's children in its own coordinates, never in actor space."""
    assert root.parent and root.name == PREFIX + root.parent.name
    deps = bpy.context.evaluated_depsgraph_get()
    base = root.matrix_world.inverted()
    verts, faces, slots, attributes = [], [], [], []
    # Fixed order makes repeated exports of the same master comparable.
    for part in sorted(root.children_recursive, key=lambda p: p.name):
        if part.type == 'EMPTY':
            continue
        assert part.type in {'CURVE', 'MESH'} and not part.hide_render
        evaluated = part.evaluated_get(deps)
        mat = base @ evaluated.matrix_world
        mesh = evaluated.to_mesh()
        start = len(verts)
        verts.extend(mat @ v.co for v in mesh.vertices)
        flip = mat.to_3x3().determinant() < 0
        for polygon in mesh.polygons:
            indices = [start + i for i in polygon.vertices]
            faces.append(indices[::-1] if flip else indices)
            material = mesh.materials[polygon.material_index]
            if material not in slots:
                slots.append(material)
            attributes.append((slots.index(material), polygon.use_smooth))
        evaluated.to_mesh_clear()
    assert faces and all(m.name.startswith('NQ4_') for m in slots), root.name
    data = bpy.data.meshes.new('Batch_' + root.name)
    data.from_pydata(verts, [], faces)
    for material in slots:
        data.materials.append(material)
    for p, (index, smooth) in zip(data.polygons, attributes):
        p.material_index, p.use_smooth = index, smooth
    assert not data.validate(), root.name
    data.update()
    obj = bpy.data.objects.new('Draw_' + root.name, data)
    bpy.context.scene.collection.objects.link(obj)
    # The unbatched source remains in the saved master. Do not save this scene.
    root.parent = None
    root.matrix_basis.identity()
    obj.parent = root
    return obj


def manifest_item(path, mounts):
    raw = path.read_bytes()
    assert raw[:4] == b'glTF' and len(raw) <= 4194304
    header = json.loads(raw[20:20 + struct.unpack_from('<I', raw, 12)[0]])
    assert 'animations' not in header and 'images' not in header and 'cameras' not in header
    assert len(header['buffers']) == 1 and 'uri' not in header['buffers'][0]
    assert set(mounts) == {n['name'][len(PREFIX):] for n in header['nodes'] if n['name'].startswith(PREFIX)}
    primitives = [p for m in header['meshes'] for p in m['primitives']]
    triangles = sum(header['accessors'][p['indices']]['count'] // 3 for p in primitives)
    assert 0 < triangles < 90000
    return dict(path=path.relative_to(ROOT).as_posix(), bytes=len(raw), sha256=hashlib.sha256(raw).hexdigest(),
                mounts=mounts, primitives=len(primitives), triangles=triangles)


def export():
    bpy.ops.wm.open_mainfile(filepath=str(MASTER), load_ui=False, use_scripts=False)
    roots = sorted((o for o in bpy.context.scene.objects if o.name.startswith(PREFIX)), key=lambda o: o.name)
    groups = {'lift': [], 'apprentice': []}
    for root in roots:
        assert root.type == 'EMPTY'
        groups['apprentice' if root.name.startswith(PREFIX + 'CH01_') else 'lift'].append(root)
    EXPORT.mkdir(parents=True, exist_ok=True)
    records = []
    for key, sockets in groups.items():
        assert sockets
        bpy.ops.object.select_all(action='DESELECT')
        for socket in sockets:
            combined = batch(socket)
            combined.select_set(True)
            socket.select_set(True)
        bpy.context.view_layer.update()
        path = EXPORT / (key + '.glb')
        bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
                                  export_animations=False, export_cameras=False, export_lights=False,
                                  export_yup=True, export_texcoords=False, export_normals=True, export_extras=False)
        records.append(manifest_item(path, [s.name[len(PREFIX):] for s in sockets]))
    # Re-import both exports independently of the editable scene.
    for item in records:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=str(ROOT / item['path']))
        scene = bpy.context.scene
        mounts = [obj for obj in scene.objects if obj.parent is None]
        assert sorted(obj.name for obj in mounts) == [PREFIX + m for m in item['mounts']]
        assert all(obj.location.length < .00001 and obj.children for obj in mounts)
        assert all(not obj.data.validate() for obj in scene.objects if obj.type == 'MESH')
        assert sum(len(o.data.polygons) for o in scene.objects if o.type == 'MESH') == item['triangles']
    result = dict(creator='John Capobianco', license='CC-BY-4.0', blender=bpy.app.version_string,
                  master=MASTER.relative_to(ROOT).as_posix(), masterSha256=hashlib.sha256(MASTER.read_bytes()).hexdigest(),
                  exports=records)
    (SOURCE / 'detail.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(records, indent=2))


if __name__ == '__main__':
    if '--export' not in sys.argv:
        assemble()
    export()
