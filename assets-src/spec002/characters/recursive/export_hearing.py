# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Reopen the native take, check registration and render into a private directory.
Run under Blender with -- followed by an empty output path. See hearing.md.
"""
import hashlib
import json
from pathlib import Path
from struct import unpack
import subprocess
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

here = Path(__file__).resolve().parent
base = here.parents[3]
output = Path(sys.argv[sys.argv.index("--")+1]).resolve()
output.mkdir(parents=True, exist_ok=False)
manifest = json.loads((here.parents[1] / "asset-manifest.json").read_text())
slot = next(a for a in manifest["additionalRenditions"] if a["batch"] == "T121")
source = base / slot["source"]
sheet = output / Path(slot["export"]).name


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def reopen(path):
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
    assert not bpy.data.libraries and not any(img.filepath for img in bpy.data.images)
    return bpy.context.scene


# Reopen the actual parents too. The early resident's trial camera cannot
# replace the working C11 survey or supply the bearing surfaces.
parents = []
for image in slot["derivedFrom"]:
    asset = next(a for a in manifest["assets"] if a["assetId"] == image)
    file = base / asset["source"]
    parent = reopen(file)
    assert parent["assetId"] == image
    sha = digest(file)
    assert json.loads((file.parent / "survey.json").read_text())["sourceSha256"] == sha
    parents.append({"assetId":image, "source":asset["source"], "sha256":sha})
    if file.name == "rig.blend":
        meshes = sorted(o.name for o in parent.objects if o.get("performer") == "CH04")
    else:
        hall_camera = parent.camera.matrix_world.copy()
        pin = parent.objects["C11_CH04"].location.copy()

scene = reopen(source)
assert scene["assetId"] == slot["assetId"]
assert [scene["rigSha256"], scene["hallSha256"]] == [row["sha256"] for row in parents]
camera = scene.camera
assert camera.name == "C11_camera" and camera.matrix_world == hall_camera
assert camera.data.type == "ORTHO" and camera.data.ortho_scale == 20
parts = scene.objects
assert parts["C11_CH04"].location == pin and (parts["CH04_body"].location - pin).length < .0001
assert meshes == sorted(o.name for o in parts if o.get("performer") == "CH04")
assert all(o.type != "MESH" or o.get("performer") == "CH04" or
           all(g.hide_render for g in o.users_collection) for o in parts)
assert scene.frame_start == 1 and scene.frame_end == 20
assert scene.render.fps == 12 and scene.render.fps_base == 1
assert scene.render.resolution_x == 2400 and scene.render.resolution_y == 1080
assert scene.render.use_border and scene.render.use_crop_to_border and scene.render.film_transparent
assert [round(x*y) for x,y in zip((scene.render.border_min_x, scene.render.border_min_y,
                                     scene.render.border_max_x, scene.render.border_max_y),
                                    (1200,540,1200,540))] == [870,164,1110,420]


def plate(location):
    x, y, _ = world_to_camera_view(scene, camera, location)
    return [round(x * 1200, 3), round((1-y) * 540, 3)]


def contact(obj, supports):
    bottom = min((obj.matrix_world @ v.co).z for v in obj.data.vertices)
    centre = obj.matrix_world.translation
    start = Vector((centre.x,centre.y,bottom+.015))
    for support in supports:
        inv = support.matrix_world.inverted()
        hit, at, *_ = support.ray_cast(inv @ start, inv.to_3x3() @ Vector((0,0,-1)))
        if hit:
            gap_mm = round(abs(bottom-(support.matrix_world @ at).z) * 1000, 4)
            assert gap_mm < .1, obj.name
            return {"on":support.name, "gapMm":gap_mm, "plate":plate(centre)}
    raise ValueError("No supporting surface for " + obj.name)


board = [o for o in parts if o.name.startswith("Cross oak")]
contacts = {o.name:contact(o, board if o.name.startswith(("Mirror", "Black")) else [parts["Black return"]])
            for o in parts if o.name.startswith(("Mirror foot", "Black return", "Talon sole"))}
assert len(contacts) == 5
shade = [o for o in parts if o.get("contact")]
assert len(shade) == 2
assert all(o.data.color_attributes.get("Falloff") for o in shade)
pins = {o.name:plate(o.location) for o in parts if o.name.startswith(("C11_walk_", "C11_photon_", "C11_CH04"))}
assert pins["C11_CH04"] == [990,348]
frames = []
for frame in range(1,21):
    scene.frame_set(frame)
    assert not parts["Copy slip"].hide_render
    assert parts["Copy slip.001"].hide_render == (frame < 10)
    lamps = [parts["Lens"+suffix].active_material.node_tree.nodes["Principled BSDF"]
             .inputs["Emission Strength"].default_value > 1 for suffix in ("", ".001")]
    assert lamps == [frame >= 6, frame >= 17]
    files = output / f"take-{frame:02d}.png"
    scene.render.filepath = str(files)
    bpy.ops.render.render(write_still=True)
    assert unpack(">II", files.read_bytes()[16:24]) == (480,512)
    frames.append({"index":frame-1, "lamps":lamps, "seals":[plate(s.matrix_world.translation)
                   for s in (parts["Copy seal"],parts["Copy seal.001"]) if not s.hide_render],
                   "bill":plate(parts["Folded bill"].matrix_world.translation)})

assert len({tuple(row["bill"]) for row in frames}) == len(frames)
tile = output / "sheet.png"
subprocess.run(["ffmpeg","-nostdin","-v","error","-threads","1","-start_number","1","-i",
                str(output/"take-%02d.png"),"-vf","tile=5x4","-frames:v","1","-threads","1",str(tile)], check=True)
assert unpack(">II",tile.read_bytes()[16:24]) == (2400,2048)
subprocess.run(["cwebp","-quiet","-q","90","-m","6","-sharp_yuv","-alpha_q","100",
                "-metadata","none",str(tile),"-o",str(sheet)], check=True)
report = {key:slot[key] for key in ("assetId","kind","roomId","title","use","source","export","author","rights")}
report.update(license="CC-BY-4.0", derivedFrom=parents, blender=bpy.app.version_string,
              camera=camera.name, anchors=pins, contacts=contacts, shades=sorted(o.name for o in shade),
              characterMeshes=len(meshes), crop=[870,120,240,256], sheet=[2400,2048], columns=5, fps=12,
              holds={m.name:m.frame-1 for m in sorted(scene.timeline_markers,key=lambda marker:marker.frame)},
              sourceSha256=digest(source), exportSha256=digest(sheet), exportBytes=sheet.stat().st_size,
              frames=frames)
(output / "hearing.json").write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n")
print("Exported", sheet.name, sheet.stat().st_size, digest(sheet))
