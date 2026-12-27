# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Reopen the native performances. Export motion only for the registered GLBs."""
import json
import sys
from hashlib import sha256
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

here = Path(__file__).resolve().parent
root = here.parents[2]
room = sys.argv[-1]
assert room in ('W05', 'W21')
rooms = here.parent / 'rooms' / room
survey = json.loads((rooms / 'survey.json').read_text())
sha = lambda file: sha256(file.read_bytes()).hexdigest()
web = root / 'public/assets/spec007/rooms' / room / 'room.glb'
assert sha(web) == survey['exportSha256']
assert sha(rooms / 'room.blend') == survey['sourceSha256']
axis = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))

def load(path):
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
    assert not bpy.data.libraries and not [i for i in bpy.data.images if i.filepath]
    assert not [t for t in bpy.data.texts if t.use_module]
    s = bpy.context.scene
    assert s.camera.name == room + '_camera'
    s.frame_set(1)
    return s


def nodes(path):
    data = path.read_bytes()
    doc = json.loads(data[20:20 + int.from_bytes(data[12:16], 'little')])
    return {v['name']: v for v in doc['nodes']}


# Both background GLBs batch vertices on translation-only pivots, in
# world axes. Recover the animated world delta around each neutral pivot.
def baked(matrix, name):
    neutral = rest[name]
    basis = matrix @ neutral.inverted() @ Matrix.Translation(neutral.translation)
    return axis @ basis @ axis.transposed()


def local(ob):
    world = baked(ob.matrix_world, ob.name)
    if ob.parent:
        return baked(ob.parent.matrix_world, ob.parent.name).inverted() @ world
    if ob.name == 'CH02_body':
        # The separate GLB root is attached to the dock by the scene.
        return Matrix.Translation(-(axis @ rest['W21_seal'].translation)) @ world
    return world


def trim(points, spin):
    # Recursively discard knots only if linear interpolation / quaternion
    # SLERP still reproduces *every* sampled frame within tolerance.
    def visit(i, j):
        a, b = points[i], points[j]
        interpolate = a.slerp if spin else a.lerp
        peak, at = .00055 if spin else .001, None
        for index in range(i + 1, j):
            v = interpolate(b, (index - i) / (j - i))
            dist = (Vector(v) - Vector(points[index])).length
            if dist > peak:
                peak, at = dist, index
        if at is None:
            return [i]
        return visit(i, at) + visit(at, j)
    last = len(points) - 1
    return visit(0, last) + [last]


def channel(name, points, spin, default):
    def vector(v):
        return [v.x, v.y, v.z, v.w] if spin else list(v)
    ref = Vector(default)
    if all((ref - Vector(vector(p))).length < .00001 for p in points):
        return None
    index = trim(points, spin)
    return dict(name=name + ('.quaternion' if spin else '.position'),
                type='quaternion' if spin else 'vector',
                times=[round(i / fps, 6) for i in index],
                values=[round(c, 6) + 0. for i in index for c in vector(points[i])])


objects = nodes(web)
if room == 'W21':
    objects.update(nodes(root / 'public/assets/spec002/characters/arp-seal/rig.glb'))
neutral = load(rooms / 'room.blend')
rest = {o.name: o.matrix_world.copy() for o in neutral.objects}
source = here / (room + '.blend')
scene = load(source)
assert len(rest) == len(scene.objects)
shots = json.loads(scene['clips'])
fps = scene.render.fps
assert fps == 24 and scene.render.fps_base == 1
joints = {name for shot in shots.values() for name in shot['targets']}
assert len(joints) == len(bpy.data.actions)
print(room, 'reopened', sha(source), len(joints), 'keyed joints', fps, 'fps')
for name in joints:
    joint = scene.objects[name]
    assert name in objects and joint.animation_data.action.layers
    assert not joint.animation_data.drivers and not joint.animation_data.nla_tracks
    assert 'matrix' not in objects[name]
    ref = objects[name].get('translation', [0, 0, 0])
    position = rest[name].translation.copy()
    if joint.parent:
        position -= rest[joint.parent.name].translation
    elif name == 'CH02_body':
        position -= rest['W21_seal'].translation
    assert (Vector(ref) - axis @ position).length < .00001, name

output = {}
for title, shot in shots.items():
    start, stop = shot['first'], shot['last']
    frames = {name: [] for name in shot['targets']}
    for frame in range(start, stop + 1):
        scene.frame_set(frame)
        for name in frames:
            basis = local(scene.objects[name])
            assert (basis.to_scale() - Vector((1, 1, 1))).length < .00001
            frames[name].append(basis)
    tracks = []
    for name, matrices in frames.items():
        node = objects[name]
        move = channel(name, [m.translation.copy() for m in matrices], False, node.get('translation', [0, 0, 0]))
        turn = channel(name, [m.to_quaternion() for m in matrices], True, node.get('rotation', [0, 0, 0, 1]))
        assert move or turn, name
        tracks.extend(t for t in (move, turn) if t)
    total = sum(len(t['times']) for t in tracks)
    output[title] = dict(name=title, duration=round((stop - start) / fps, 6), tracks=tracks)
    print(title, start, stop, len(tracks), 'tracks', total, '/', len(tracks) * (stop - start + 1), 'samples')
target = root / 'src/presentation/wilderness' / (room + '-motion.json')
target.write_text(json.dumps(output, separators=(',', ':')) + '\n')
print(target.name, target.stat().st_size, 'bytes', sha(target))
