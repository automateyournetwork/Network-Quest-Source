# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Offline, read-only W21 master inspection for the W01 derivative.
import bpy
import hashlib
import json
from pathlib import Path
here=Path(__file__).resolve().parent
root=here.parents[3]
check=json.loads((here/'chair.json').read_text())
source=root/check['source']
assert hashlib.sha256(source.read_bytes()).hexdigest()==check['sourceSha256']
bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False,use_scripts=False)
bpy.context.view_layer.update()
scene=bpy.context.scene
parent=scene.objects[check['kept'][0]['name']]
fold=scene.objects[check['kept'][1]['name']]
assert parent['assetId']==check['sourceId'] and fold.parent==parent
assert scene.camera.name=='W21_camera' and not bpy.data.libraries
parts=[child for child in parent.children_recursive if child.type=='MESH']
assert len(parts)>=30
for obj,row in zip((parent,fold),check['kept']):
    p=obj.matrix_world.translation if obj==parent else obj.location
    print('Chair pivot',obj.name,list(p))
    assert all(abs(a-b)<.0001 for a,b in zip((p.x,p.z,-p.y),row['translation']))
contact=min((ob.matrix_world @ v.co).z for ob in parts for v in ob.data.vertices)
assert abs(parent.matrix_world.translation.z-contact-check['rootTranslation'][1])<.0001
print('Chair inspected',bpy.app.version_string,len(parts),'meshes',len(fold.children),'hinged struts and stripes',contact)
assert hashlib.sha256(source.read_bytes()).hexdigest()==check['sourceSha256']
