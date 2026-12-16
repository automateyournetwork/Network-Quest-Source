# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Construct one native cast master in an isolated project copy.

Run from Blender with -- CH01, CH02 or CH04–CH25. Existing hand edits are
replaced. CH03 uses the separately approved Spanning Tree builder.
"""
import json
import sys
from pathlib import Path
from math import radians
import bpy
from mathutils import Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
import cast as c

tag = sys.argv[sys.argv.index('--')+1]
workers = ('CH06','CH07','CH08','CH09','CH10','CH11','CH12')
district = ('CH13','CH14','CH15','CH16','CH17','CH18','CH19')
final = ('CH20','CH21','CH22','CH23','CH24','CH25')
assert tag in ('CH01', 'CH02', 'CH04', 'CH05', *workers, *district, *final)
register = json.loads((here.parent/'asset-manifest.json').read_text())
asset = next(a for a in register['assets'] if a['assetId'] == 'spec002:ASSET-'+tag)
code = asset['roomId'].split(':')[-1]
base = 'C07' if tag == 'CH04' else code
room = here.parent/'rooms'/base/'room.blend'
bpy.ops.wm.open_mainfile(filepath=str(room), load_ui=False, use_scripts=False)
scene = bpy.context.scene
scene.name = asset['title'] + ' · ' + code
scene['assetId'] = asset['assetId']
scene['roomId'] = asset['roomId']
scene['subject'] = asset['semanticIdentity']
scene['scope'] = 'Performer and hinges. Room camera, cast and survey surfaces are scale references.'
scene['origin'] = base+'_camera'
scene['credit'] = 'John Capobianco / Network Quest, 2026. CC BY 4.0'
# Retain the real camera, scale figures and local contact surfaces. Remove
# the resident study and unrelated scenery from this new, independent file.
pins = [tag] + [stem+'_'+s for stem in ('walk','photon') for s in ('entry','0','1','2')]
keep = {code+'_'+name for name in pins}
floor = {
    'C01': ('Contact plane',),
    'C02': ('Cross oak.',) if tag == 'CH08' else ('Contact plane',),
    'C03': ('Contact plane',),
    'C04': ('Cross oak.', 'Deck verge.', 'Rolled pin line.'),
    'C05': ('Riveted plaque',) if tag == 'CH15' else ('Cross oak.',),
    'C06': ('Cross oak.',),
    'C07': ('Cross oak.', 'Fitting bed.007', 'Fitting bed.006', 'Fitting bed.005', 'Half lectern',
            'Reading edge', 'Court papers', 'Blank roller'),
    'C08': ('Antenna boss.007', 'End insulator.007') if tag == 'CH20' else ('Crossbar', 'Keeper perch'),
    'C10': ('Cross oak.',),
    'C11': () if tag == 'CH04' else ('Cross oak.',),
    'C12': ('Cross oak.',),
}
remove = []
for obj in scene.objects:
    group = obj.users_collection[0].name
    if group.startswith('99 ·') or group == base+'_tailoring':
        continue
    if obj == scene.camera or (obj.type == 'LIGHT' and obj.data.type == 'AREA'):
        continue
    if obj.name in keep or obj.name.startswith(floor[code]):
        continue
    remove.append(obj)
bpy.data.batch_remove(remove)
for group in list(bpy.data.collections):
    if not group.objects:
        bpy.data.collections.remove(group)
bpy.ops.outliner.orphans_purge(do_recursive=True)
guide = c.collection('97 · Contact survey')
if tag == 'CH04':
    # C11 has an engraved stage until its furnished set arrives. Re-register
    # the C07 camera, assistants and tailoring at the witness mirror.
    scene.camera.name = 'C11_camera'
    scene.camera.data.name = 'C11 · camera'
    def deck(x, y):
        return V((x-600, (430-y)/c.U.y, 0))/60
    def mark(suffix, at):
        o = bpy.data.objects.new('C11_'+suffix, None)
        o.location = at
        o.empty_display_size = .15
        guide.objects.link(o)
        return o
    previous = V((348, (430-428)/c.U.y, 2.2))/60
    entry = deck(798, 416)
    delta = entry-previous
    tailoring = bpy.data.collections['C07_tailoring']
    tailoring.name = 'C11_tailoring'
    for obj in list(tailoring.objects)+list(next(g for g in bpy.data.collections if g.name.startswith('99 ·')).objects):
        if not obj.parent:
            obj.location += delta
    mark('CH04', deck(990, 348))
    for label, x, y, sign in [('entry',798,416,-1),('0',366,449,1),('1',810,440,-1)]:
        m = mark('walk_'+label, deck(x, y))
        m['heading'] = sign*.36
        # Photon banks toward the apron at the second stop, clearing the left foot of the glass.
        forward = -61 if label == '1' else -12
        mark('photon_'+label, m.location+V((-57*sign, forward, 27 if sign > 0 else 4))/60)
    data = bpy.data.meshes.new('Hall survey surface')
    data.from_pydata([(-10,-3,0),(10,-3,0),(10,5,0),(-10,5,0)],[],[(0,1,2,3)])
    data.materials.append(c.finish('Trial decking','8c6242'))
    guide.objects.link(bpy.data.objects.new('Hall survey surface',data))
else:
    for obj in list(scene.objects):
        if obj.name.startswith(floor[code]):
            for group in list(obj.users_collection):
                group.objects.unlink(obj)
            guide.objects.link(obj)
for obj in scene.objects:
    if obj.type == 'EMPTY':
        obj.show_name = False
for group in bpy.data.collections:
    group.hide_viewport = False
anchor = scene.objects[code+'_'+tag]
c.begin(tag, anchor.location)
if tag in final:
    from final_cast import performances
    performances[tag]()
elif tag in district:
    from district_cast import performances
    performances[tag]()
elif tag in workers:
    from workshop_cast import performances
    performances[tag]()
else:
    from performers import switchmaster, registrar, echoes, moth
    {'CH01': switchmaster, 'CH02': registrar, 'CH04': echoes, 'CH05': moth}[tag]()
bpy.context.view_layer.update()
for space in bpy.context.screen.areas:
    if space.type == 'VIEW_3D':
        view = space.spaces.active
        view.region_3d.view_perspective='CAMERA'
        view.overlay.show_overlays=False
        view.shading.color_type='MATERIAL'
        view.shading.show_cavity=True
        view.shading.cavity_type='WORLD'
        view.shading.show_shadows=True
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active=c.joints['body']
bpy.ops.outliner.orphans_purge(do_recursive=True)
destination = here.parents[2]/asset['source']
destination.parent.mkdir(parents=True, exist_ok=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(destination), compress=True)
print('SAVED', code, tag, len(scene.objects), 'objects', len(c.joints), 'hinges')
