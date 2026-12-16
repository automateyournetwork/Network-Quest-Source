# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Reopen registered rooms without saving. Called by render-atlas.mjs."""
import hashlib
import json
import sys
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view

ROOT = Path(__file__).resolve().parents[3]
OUT = Path(sys.argv[sys.argv.index("--") + 1])


def survey(entry):
    code = entry["roomId"].split(":")[1]
    file = ROOT / entry["source"]["path"]
    if hashlib.sha256(file.read_bytes()).hexdigest() != entry["source"]["sha256"]:
        raise ValueError(f"Unregistered native room {code}")
    bpy.ops.wm.open_mainfile(filepath=str(file), load_ui=False, use_scripts=False)
    scene = bpy.context.scene
    camera = scene.camera
    if not (camera and camera.name == entry["camera"] and camera.data.type == "ORTHO"
            and abs(camera.data.ortho_scale - 20) < 1e-5 and camera.data.shift_x == camera.data.shift_y == 0):
        raise ValueError(f"Check the working camera in {code}")
    scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    scene.render.resolution_percentage = 100
    if scene.render.pixel_aspect_x != scene.render.pixel_aspect_y:
        raise ValueError("Square pixels required")
    bpy.context.view_layer.update()

    def project(obj):
        xy = world_to_camera_view(scene, camera, obj.matrix_world.translation)
        return [round(xy.x * 1280, 3), round((1 - xy.y) * 720, 3)]

    pins = {obj.name: project(obj) for obj in scene.objects
            if obj.type == "EMPTY" and obj.name.startswith(code + "_")}
    for mark in (entry["walk"], entry["companion"]):
        if mark not in pins:
            raise ValueError(f"Missing travel mark {mark}")
    return {
        "name": camera.name,
        "blender": bpy.app.version_string,
        "orthographicWidthM": camera.data.ortho_scale,
        "worldFromCameraBlender": [[round(v, 8) for v in row] for row in camera.matrix_world],
        "nativeMeshes": sum(obj.type == "MESH" for obj in scene.objects),
        "bevelModifiers": sum(m.type == "BEVEL" for obj in scene.objects for m in obj.modifiers),
        "pins": pins,
    }


records = json.loads((ROOT / "assets-src/spec002/images/scene-layers.json").read_text())
cameras = {row["roomId"]: survey(row) for row in records["cameras"]}
OUT.write_text(json.dumps(cameras, ensure_ascii=False, sort_keys=True, indent=2) + "\n")
